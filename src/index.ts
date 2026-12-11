import { withImages, type Env } from "./config";
import { handleAuth } from "./auth/routes";
import { currentUser } from "./auth/session";
import { eventsBetween, eventsStarting, getEvent, getMeta } from "./db";
import { isMondayJst, notifyNew, weeklyDigest } from "./notify";
import { sendDiscord } from "./notify/discord";
import { processBatch, syncList, translateMissingTitles } from "./sync";
import { addDays, nearestFirst, todayJst } from "./util/date";
import { applyFilters, type Filters } from "./filters";
import { handleTelegram } from "./telegram/bot";
import { renderEvent, renderHome } from "./web/render";

const SOON_DAYS = 14;
// Free plan: 50 subrequests per run. Each event in a batch uses 3: the detail
// page, the field translation and the description translation. The hourly run
// uses up to 3 for titles and 45 for a batch of 15 (BATCH_SIZE).
const TITLE_CALLS_PER_RUN = 3;
// The daily sync uses up to 11 fetches, so its batch is smaller.
const BATCH_AFTER_SYNC = 12;

const html = (body: string, status = 200) =>
  new Response(body, {
    status,
    headers: {
      "content-type": "text/html; charset=utf-8",
      "x-robots-tag": "noindex, nofollow",
    },
  });

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data, null, 2), {
    status,
    headers: { "content-type": "application/json; charset=utf-8" },
  });

const NO_FILTERS: Filters = { area: null, category: null, freeOnly: false };

function filtersFrom(url: URL): Filters {
  return {
    area: url.searchParams.get("area") || null,
    category: url.searchParams.get("category") || null,
    freeOnly: url.searchParams.get("free") === "1",
  };
}

async function homeData(env: Env, f: Filters) {
  const today = todayJst();
  const onNow = await eventsBetween(env.DB, today, today);
  const now = withImages(env, nearestFirst(applyFilters(onNow, f), today));
  const soonFrom = addDays(today, 1);
  const soonTo = addDays(today, SOON_DAYS);
  const starting = await eventsStarting(env.DB, soonFrom, soonTo);
  const soon = withImages(env, nearestFirst(applyFilters(starting, f), today));
  return { today, now, soon };
}

// Manual runs, for example to backfill faster. Needs ADMIN_TOKEN.
async function handleAdmin(url: URL, req: Request, env: Env): Promise<Response> {
  const auth = req.headers.get("authorization");
  if (!env.ADMIN_TOKEN || auth !== `Bearer ${env.ADMIN_TOKEN}`) {
    return new Response("forbidden", { status: 403 });
  }
  const task = url.searchParams.get("task");
  if (task === "sync") return json(await syncList(env));
  if (task === "batch") return json(await processBatch(env));
  if (task === "titles") return json(await translateMissingTitles(env, TITLE_CALLS_PER_RUN));
  if (task === "notify") return json({ notified: await notifyNew(env) });
  if (task === "digest") return json({ digest: await weeklyDigest(env) });
  if (task === "webhook") return json(await setupTelegram(env, url.origin));
  return json({ error: "task must be sync, batch, titles, notify, digest or webhook" }, 400);
}

// Points the bot at this Worker. The token stays inside the Worker.
async function setupTelegram(env: Env, origin: string) {
  if (!env.TELEGRAM_BOT_TOKEN || !env.TELEGRAM_WEBHOOK_SECRET) {
    return { error: "Set TELEGRAM_BOT_TOKEN and TELEGRAM_WEBHOOK_SECRET first." };
  }
  const api = `${env.TELEGRAM_API_BASE || "https://api.telegram.org"}/bot${env.TELEGRAM_BOT_TOKEN}`;
  const call = async (method: string, body: unknown) => {
    const res = await fetch(`${api}/${method}`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return res.json();
  };
  const webhook = await call("setWebhook", {
    url: `${origin}/telegram/webhook`,
    secret_token: env.TELEGRAM_WEBHOOK_SECRET,
    allowed_updates: ["message"],
    drop_pending_updates: true,
  });
  const commands = await call("setMyCommands", {
    commands: [
      { command: "start", description: "Get event alerts" },
      { command: "now", description: "Events on today" },
      { command: "week", description: "Events starting in the next 7 days" },
      { command: "reset", description: "Reset your website password" },
      { command: "stop", description: "Stop the alerts" },
    ],
  });
  const me = (await call("getMe", {})) as { result?: { username?: string } };
  return { webhook, commands, botUsername: me.result?.username ?? null };
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    const path = url.pathname;

    if (path === "/robots.txt") return new Response("User-agent: *\nDisallow: /\n");
    if (path === "/telegram/webhook" && req.method === "POST") return handleTelegram(req, env);
    if (path === "/admin/run" && req.method === "POST") return handleAdmin(url, req, env);

    const authResponse = await handleAuth(req, url, env);
    if (authResponse) return authResponse;

    const user = await currentUser(req, env.DB);
    const viewer = user ? { username: user.username } : null;

    if (path === "/" || path === "/api/events.json") {
      // The home page always lists every event. Its filter panel dims the
      // events that do not match, in the browser.
      const api = path === "/api/events.json";
      const f = api ? filtersFrom(url) : NO_FILTERS;
      const { today, now, soon } = await homeData(env, f);
      if (api) return json({ today, now, soon });
      const lastSync = await getMeta(env.DB, "last_list_sync");
      return html(renderHome(now, soon, today, SOON_DAYS, lastSync, viewer));
    }

    const m = /^\/event\/(\d+)$/.exec(path);
    if (m) {
      const row = await getEvent(env.DB, Number(m[1]));
      if (!row) return html("<h1>Not found</h1>", 404);
      const [shown] = withImages(env, [row]);
      return html(renderEvent(shown, viewer));
    }
    return html("<h1>Not found</h1>", 404);
  },

  async scheduled(controller: ScheduledController, env: Env): Promise<void> {
    switch (controller.cron) {
      case "0 21 * * *": {
        try {
          console.log("sync", JSON.stringify(await syncList(env)));
        } catch (e) {
          const msg = `⚠️ Kyoto event sync failed: ${(e as Error).message}`;
          console.error(msg);
          if (env.DISCORD_WEBHOOK_URL) await sendDiscord(env.DISCORD_WEBHOOK_URL, msg);
        }
        const batch = await processBatch(env, new Date(), BATCH_AFTER_SYNC);
        console.log("batch", JSON.stringify(batch));
        break;
      }
      case "30 * * * *":
        const titles = await translateMissingTitles(env, TITLE_CALLS_PER_RUN);
        console.log("titles", JSON.stringify(titles));
        console.log("batch", JSON.stringify(await processBatch(env)));
        break;
      case "0 23 * * *":
        console.log("notified", await notifyNew(env));
        if (isMondayJst()) console.log("digest", await weeklyDigest(env));
        break;
      default:
        console.warn(`unknown cron ${controller.cron}`);
    }
  },
} satisfies ExportedHandler<Env>;
