import type { Env } from "./config";
import { handleAuth } from "./auth/routes";
import { currentUser } from "./auth/session";
import { eventsBetween, eventsStarting, getEvent, getMeta } from "./db";
import { isMondayJst, notifyNew, weeklyDigest } from "./notify";
import { sendDiscord } from "./notify/discord";
import { processBatch, syncList } from "./sync";
import { addDays, todayJst } from "./util/date";
import { applyFilters, type Filters } from "./filters";
import { handleTelegram } from "./telegram/bot";
import { renderEvent, renderHome } from "./web/render";

const SOON_DAYS = 14;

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

function filtersFrom(url: URL): Filters {
  return {
    area: url.searchParams.get("area") || null,
    category: url.searchParams.get("category") || null,
    freeOnly: url.searchParams.get("free") === "1",
  };
}

async function homeData(env: Env, f: Filters) {
  const today = todayJst();
  const now = applyFilters(await eventsBetween(env.DB, today, today), f);
  const soonFrom = addDays(today, 1);
  const soonTo = addDays(today, SOON_DAYS);
  const soon = applyFilters(await eventsStarting(env.DB, soonFrom, soonTo), f);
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
  if (task === "notify") return json({ notified: await notifyNew(env) });
  if (task === "digest") return json({ digest: await weeklyDigest(env) });
  return json({ error: "task must be sync, batch, notify or digest" }, 400);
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
      const f = filtersFrom(url);
      const { today, now, soon } = await homeData(env, f);
      if (path === "/api/events.json") return json({ today, now, soon });
      const lastSync = await getMeta(env.DB, "last_list_sync");
      return html(renderHome(now, soon, f, today, SOON_DAYS, lastSync, viewer));
    }

    const m = /^\/event\/(\d+)$/.exec(path);
    if (m) {
      const row = await getEvent(env.DB, Number(m[1]));
      return row ? html(renderEvent(row, viewer)) : html("<h1>Not found</h1>", 404);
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
        console.log("batch", JSON.stringify(await processBatch(env)));
        break;
      }
      case "30 * * * *":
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
