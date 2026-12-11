import { MAX_ENRICH_ATTEMPTS, MAX_LIST_PAGES, USER_AGENT, type Env } from "./config";
import {
  applyEnTitles,
  countEvents,
  markEnrichFailed,
  pendingEvents,
  saveDescription,
  saveDetail,
  saveTitles,
  saveTranslation,
  setMeta,
  titlesToTranslate,
  upsertListItems,
} from "./db";
import {
  TITLES_PER_CALL,
  translateDescription,
  translateEvent,
  translateTitles,
} from "./enrich";
import { fetchEnTitles } from "./scrape/enApi";
import { detailUrl, parseDetail } from "./scrape/jaDetail";
import { listUrl, parseList, type ListItem } from "./scrape/jaList";
import { addDays, todayJst } from "./util/date";

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function fetchHtml(url: string): Promise<string> {
  const res = await fetch(url, { headers: { "user-agent": USER_AGENT } });
  if (!res.ok) throw new Error(`GET ${url} -> ${res.status}`);
  return res.text();
}

export interface SyncResult {
  listed: number;
  total: number | null;
  enTitles: number | string;
}

export async function syncList(env: Env, now = new Date()): Promise<SyncResult> {
  const today = todayJst(now);
  const end = addDays(today, Number(env.LOOKAHEAD_DAYS));
  const items: ListItem[] = [];
  let total: number | null = null;

  for (let page = 1; page <= MAX_LIST_PAGES; page++) {
    if (page > 1) await sleep(1000);
    const parsed = parseList(await fetchHtml(listUrl(today, end, page)));
    total = parsed.total;
    items.push(...parsed.items);
    if (parsed.items.length === 0 || (total !== null && items.length >= total)) break;
  }

  if (items.length === 0) {
    throw new Error("The list sync found 0 events. The page layout may have changed.");
  }

  const stamp = now.toISOString();
  const baseline = (await countEvents(env.DB)) === 0;
  await upsertListItems(env.DB, items, stamp, baseline);

  // The English site is optional. A failure here must not stop the sync.
  let enTitles: number | string;
  try {
    const titles = await fetchEnTitles();
    await applyEnTitles(env.DB, titles);
    enTitles = titles.length;
  } catch (e) {
    enTitles = `failed: ${(e as Error).message}`;
  }

  await setMeta(env.DB, "last_list_sync", stamp);
  return { listed: items.length, total, enTitles };
}

export interface BatchResult {
  details: number;
  translated: number;
  described: number;
  failed: number;
}

export async function processBatch(
  env: Env,
  now = new Date(),
  limit = Number(env.BATCH_SIZE),
): Promise<BatchResult> {
  const today = todayJst(now);
  const rows = await pendingEvents(env.DB, today, limit, MAX_ENRICH_ATTEMPTS);
  const result: BatchResult = { details: 0, translated: 0, described: 0, failed: 0 };

  for (const row of rows) {
    try {
      await sleep(1000);
      const detail = parseDetail(await fetchHtml(detailUrl(row.event_id)));
      const stamp = new Date().toISOString();
      await saveDetail(env.DB, row.event_id, detail, stamp);
      result.details++;

      const merged = {
        ...row,
        venue_ja: detail.venueJa,
        hours_ja: detail.hoursJa,
        closed_ja: detail.closedJa,
        access_ja: detail.accessJa,
        price_ja: detail.priceJa,
      };
      // The small model sometimes gives no usable reply. A retry uses the larger
      // model, with the same number of calls.
      const model = row.enrich_attempts > 0 ? env.TITLE_MODEL : env.AI_MODEL;
      const t = await translateEvent(env.AI, model, merged, detail.descriptionJa);
      if (!t) throw new Error("no usable translation");
      await saveTranslation(env.DB, row.event_id, t, stamp);
      result.translated++;

      // A failed description translation does not undo the rest. The page then
      // shows the Japanese text, and a later batch tries again, up to the
      // attempt limit.
      if (detail.descriptionJa && !row.description_en) {
        let en: string | null = null;
        try {
          en = await translateDescription(env.AI, model, detail.descriptionJa);
        } catch (e) {
          console.error(`event ${row.event_id} description: ${(e as Error).message}`);
        }
        if (en) {
          await saveDescription(env.DB, row.event_id, en);
          result.described++;
        } else {
          console.error(`event ${row.event_id} description: no usable translation`);
          await markEnrichFailed(env.DB, row.event_id);
        }
      }
    } catch (e) {
      console.error(`event ${row.event_id}: ${(e as Error).message}`);
      await markEnrichFailed(env.DB, row.event_id);
      result.failed++;
    }
  }
  return result;
}

// Title-only translation, so that every event shows an English title soon.
// Each AI call translates TITLES_PER_CALL titles.
export async function translateMissingTitles(
  env: Env,
  maxCalls: number,
  now = new Date(),
): Promise<{ translated: number; calls: number }> {
  const jobs = await titlesToTranslate(env.DB, todayJst(now), maxCalls * TITLES_PER_CALL);
  let translated = 0;
  let calls = 0;
  for (let i = 0; i < jobs.length; i += TITLES_PER_CALL) {
    calls++;
    try {
      const chunk = jobs.slice(i, i + TITLES_PER_CALL);
      const titles = await translateTitles(env.AI, env.TITLE_MODEL, chunk);
      await saveTitles(env.DB, titles);
      translated += titles.size;
    } catch (e) {
      console.error(`title batch ${calls}: ${(e as Error).message}`);
    }
  }
  return { translated, calls };
}
