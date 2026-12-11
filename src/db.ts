import type { Detail } from "./scrape/jaDetail";
import type { EnTitle } from "./scrape/enApi";
import type { ListItem } from "./scrape/jaList";
import { isFree } from "./scrape/jaDetail";
import type { Translation } from "./enrich";

export interface EventRow {
  event_id: number;
  title_ja: string;
  title_en: string | null;
  title_en_source: "official" | "mt" | null;
  start_date: string | null;
  end_date: string | null;
  date_text_ja: string | null;
  category_ja: string | null;
  areas_ja: string | null;
  hours_ja: string | null;
  hours_en: string | null;
  closed_ja: string | null;
  closed_en: string | null;
  venue_ja: string | null;
  venue_en: string | null;
  access_ja: string | null;
  access_en: string | null;
  price_ja: string | null;
  price_en: string | null;
  is_free: number | null;
  official_url: string | null;
  phone: string | null;
  source_url_en: string | null;
  summary_en: string | null;
  description_ja: string | null;
  description_en: string | null;
  image_url: string | null;
  list_hash: string | null;
  detail_fetched_at: string | null;
  enriched_at: string | null;
  enrich_attempts: number;
  first_seen: string;
  last_seen: string;
  notified_at: string | null;
}

export async function countEvents(db: D1Database): Promise<number> {
  const row = await db.prepare("SELECT COUNT(*) AS n FROM events").first<{ n: number }>();
  return row?.n ?? 0;
}

// A changed list card resets the detail and translation, so both run again.
// On the first sync (baseline = true) all events count as already notified,
// so the first digest does not hold every current event.
export async function upsertListItems(
  db: D1Database,
  items: ListItem[],
  now: string,
  baseline: boolean,
): Promise<void> {
  const sql = `
    INSERT INTO events (
      event_id, title_ja, start_date, end_date, date_text_ja, category_ja, areas_ja,
      list_hash, first_seen, last_seen, notified_at, image_url
    ) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?9, ?10, ?11)
    ON CONFLICT (event_id) DO UPDATE SET
      title_en = CASE
        WHEN events.title_ja = excluded.title_ja OR events.title_en_source = 'official'
        THEN events.title_en ELSE NULL END,
      title_en_source = CASE
        WHEN events.title_ja = excluded.title_ja OR events.title_en_source = 'official'
        THEN events.title_en_source ELSE NULL END,
      title_ja = excluded.title_ja,
      start_date = excluded.start_date,
      end_date = excluded.end_date,
      date_text_ja = excluded.date_text_ja,
      category_ja = excluded.category_ja,
      areas_ja = excluded.areas_ja,
      image_url = excluded.image_url,
      last_seen = excluded.last_seen,
      detail_fetched_at = CASE WHEN events.list_hash = excluded.list_hash
        THEN events.detail_fetched_at ELSE NULL END,
      enriched_at = CASE WHEN events.list_hash = excluded.list_hash
        THEN events.enriched_at ELSE NULL END,
      enrich_attempts = CASE WHEN events.list_hash = excluded.list_hash
        THEN events.enrich_attempts ELSE 0 END,
      list_hash = excluded.list_hash`;
  const stmt = db.prepare(sql);
  const notifiedAt = baseline ? now : null;
  const batch = items.map((i) =>
    stmt.bind(
      i.eventId,
      i.titleJa,
      i.startDate,
      i.endDate,
      i.dateTextJa,
      i.categoryJa,
      i.areasJa.join(","),
      i.listHash,
      now,
      notifiedAt,
      i.imageUrl,
    ),
  );
  for (let i = 0; i < batch.length; i += 50) {
    await db.batch(batch.slice(i, i + 50));
  }
}

export async function applyEnTitles(db: D1Database, titles: EnTitle[]): Promise<void> {
  const stmt = db.prepare(
    `UPDATE events SET title_en = ?2, title_en_source = 'official', source_url_en = ?3
     WHERE event_id = ?1`,
  );
  const batch = titles.map((t) => stmt.bind(t.eventId, t.titleEn, t.url));
  for (let i = 0; i < batch.length; i += 50) {
    await db.batch(batch.slice(i, i + 50));
  }
}

export async function pendingEvents(
  db: D1Database,
  today: string,
  limit: number,
  maxAttempts: number,
): Promise<EventRow[]> {
  const { results } = await db
    .prepare(
      `SELECT * FROM events
       WHERE (detail_fetched_at IS NULL OR enriched_at IS NULL
              OR (description_ja IS NOT NULL AND description_en IS NULL))
         AND enrich_attempts < ?3
         AND (end_date IS NULL OR end_date >= ?1)
       ORDER BY start_date ASC
       LIMIT ?2`,
    )
    .bind(today, limit, maxAttempts)
    .all<EventRow>();
  return results;
}

export async function saveDetail(
  db: D1Database,
  eventId: number,
  d: Detail,
  now: string,
): Promise<void> {
  const free = isFree(d.priceJa);
  await db
    .prepare(
      `UPDATE events SET
         hours_ja = ?2, closed_ja = ?3, venue_ja = ?4, access_ja = ?5, price_ja = ?6,
         is_free = ?7, official_url = ?8, phone = ?9, detail_fetched_at = ?10,
         description_ja = ?11,
         description_en = CASE WHEN description_ja IS ?11 THEN description_en ELSE NULL END
       WHERE event_id = ?1`,
    )
    .bind(
      eventId,
      d.hoursJa,
      d.closedJa,
      d.venueJa,
      d.accessJa,
      d.priceJa,
      free === null ? null : free ? 1 : 0,
      d.officialUrl,
      d.phone,
      now,
      d.descriptionJa,
    )
    .run();
}

// The title comes from the title step (a larger model) or the official site.
// This step only fills a title that is still missing.
export async function saveTranslation(
  db: D1Database,
  eventId: number,
  t: Translation,
  now: string,
): Promise<void> {
  await db
    .prepare(
      `UPDATE events SET
         title_en = COALESCE(title_en, ?2),
         title_en_source = COALESCE(title_en_source, 'mt'),
         venue_en = ?3, hours_en = ?4, closed_en = ?5, access_en = ?6, price_en = ?7,
         summary_en = ?8, enriched_at = ?9
       WHERE event_id = ?1`,
    )
    .bind(eventId, t.title, t.venue, t.hours, t.closed, t.access, t.price, t.summary, now)
    .run();
}

export async function saveDescription(
  db: D1Database,
  eventId: number,
  descriptionEn: string,
): Promise<void> {
  await db
    .prepare("UPDATE events SET description_en = ?2 WHERE event_id = ?1")
    .bind(eventId, descriptionEn)
    .run();
}

export async function markEnrichFailed(db: D1Database, eventId: number): Promise<void> {
  await db
    .prepare("UPDATE events SET enrich_attempts = enrich_attempts + 1 WHERE event_id = ?1")
    .bind(eventId)
    .run();
}

export async function getEvent(db: D1Database, eventId: number): Promise<EventRow | null> {
  return db.prepare("SELECT * FROM events WHERE event_id = ?1").bind(eventId).first<EventRow>();
}

// Events that are on during [from, to]. "Now" is from = to = today.
export async function eventsBetween(
  db: D1Database,
  from: string,
  to: string,
): Promise<EventRow[]> {
  const { results } = await db
    .prepare(
      `SELECT * FROM events
       WHERE start_date <= ?2 AND end_date >= ?1
       ORDER BY start_date ASC, event_id ASC`,
    )
    .bind(from, to)
    .all<EventRow>();
  return results;
}

// Waits for the translation, but sends after the last failed attempt.
export async function unnotifiedEvents(
  db: D1Database,
  today: string,
  maxAttempts: number,
): Promise<EventRow[]> {
  const { results } = await db
    .prepare(
      `SELECT * FROM events
       WHERE notified_at IS NULL
         AND end_date >= ?1
         AND (enriched_at IS NOT NULL OR enrich_attempts >= ?2)
       ORDER BY start_date ASC`,
    )
    .bind(today, maxAttempts)
    .all<EventRow>();
  return results;
}

export async function markNotified(db: D1Database, ids: number[], now: string): Promise<void> {
  const stmt = db.prepare("UPDATE events SET notified_at = ?2 WHERE event_id = ?1");
  for (let i = 0; i < ids.length; i += 50) {
    await db.batch(ids.slice(i, i + 50).map((id) => stmt.bind(id, now)));
  }
}

export interface ChatTarget {
  chat_id: number;
  pref_areas: string | null;
  pref_categories: string | null;
  pref_free_only: number | null;
}

// A chat with no linked account has no preferences, so it gets every event.
export async function telegramChats(db: D1Database): Promise<ChatTarget[]> {
  const { results } = await db
    .prepare(
      `SELECT c.chat_id, u.pref_areas, u.pref_categories, u.pref_free_only
       FROM telegram_chats c LEFT JOIN users u ON u.telegram_chat_id = c.chat_id`,
    )
    .all<ChatTarget>();
  return results;
}

export async function addTelegramChat(db: D1Database, chatId: number, now: string) {
  await db
    .prepare("INSERT OR IGNORE INTO telegram_chats (chat_id, created_at) VALUES (?1, ?2)")
    .bind(chatId, now)
    .run();
}

export async function removeTelegramChat(db: D1Database, chatId: number) {
  await db.prepare("DELETE FROM telegram_chats WHERE chat_id = ?1").bind(chatId).run();
}

export async function getMeta(db: D1Database, key: string): Promise<string | null> {
  const row = await db
    .prepare("SELECT value FROM meta WHERE key = ?1")
    .bind(key)
    .first<{ value: string }>();
  return row?.value ?? null;
}

export async function setMeta(db: D1Database, key: string, value: string): Promise<void> {
  await db
    .prepare(
      "INSERT INTO meta (key, value) VALUES (?1, ?2) ON CONFLICT (key) DO UPDATE SET value = ?2",
    )
    .bind(key, value)
    .run();
}

export async function eventsStarting(
  db: D1Database,
  from: string,
  to: string,
): Promise<EventRow[]> {
  const { results } = await db
    .prepare(
      `SELECT * FROM events WHERE start_date BETWEEN ?1 AND ?2
       ORDER BY start_date ASC, event_id ASC`,
    )
    .bind(from, to)
    .all<EventRow>();
  return results;
}

// Events that started before `from` and end on or before `to`.
export async function eventsEnding(
  db: D1Database,
  from: string,
  to: string,
): Promise<EventRow[]> {
  const { results } = await db
    .prepare(
      `SELECT * FROM events WHERE start_date < ?1 AND end_date BETWEEN ?1 AND ?2
       ORDER BY end_date ASC, event_id ASC`,
    )
    .bind(from, to)
    .all<EventRow>();
  return results;
}

export interface TitleJob {
  event_id: number;
  title_ja: string;
}

// Events without any English title. Current and upcoming events go first.
export async function titlesToTranslate(
  db: D1Database,
  today: string,
  limit: number,
): Promise<TitleJob[]> {
  const { results } = await db
    .prepare(
      `SELECT event_id, title_ja FROM events
       WHERE title_en IS NULL AND (end_date IS NULL OR end_date >= ?1)
       ORDER BY start_date ASC LIMIT ?2`,
    )
    .bind(today, limit)
    .all<TitleJob>();
  return results;
}

// Never replaces a title that is already there.
export async function saveTitles(db: D1Database, titles: Map<number, string>): Promise<void> {
  const stmt = db.prepare(
    `UPDATE events SET title_en = ?2, title_en_source = 'mt'
     WHERE event_id = ?1 AND title_en IS NULL`,
  );
  const batch = [...titles].map(([id, title]) => stmt.bind(id, title));
  for (let i = 0; i < batch.length; i += 50) {
    await db.batch(batch.slice(i, i + 50));
  }
}
