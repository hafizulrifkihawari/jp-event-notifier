import { prefsOf } from "../auth/db";
import { MAX_ENRICH_ATTEMPTS, withImages, type Env } from "../config";
import { matchesPrefs } from "../filters";
import {
  eventsEnding,
  eventsStarting,
  markNotified,
  telegramChats,
  unnotifiedEvents,
  type EventRow,
} from "../db";
import { addDays, todayJst, weekdayJst } from "../util/date";
import { discordPayloads, sendDiscord } from "./discord";
import { sendEvents } from "./telegram";

const MAX_DISCORD_MESSAGES = 8;
const DISCORD_EVENTS_PER_MESSAGE = 10;
// Free plan: 50 subrequests per run. Every Telegram message is one subrequest, and
// all chats share this budget.
const TELEGRAM_SENDS_PER_RUN = 35;

// Events that one chat gets in a run. One message goes to the header and one to the
// "and N more" note.
function eventsPerChat(chats: number): number {
  return Math.max(1, Math.floor(TELEGRAM_SENDS_PER_RUN / Math.max(1, chats)) - 2);
}

// Sends to every channel. Returns how many channels got the message.
export async function broadcast(
  env: Env,
  header: string,
  allRows: EventRow[],
): Promise<number> {
  const rows = withImages(env, allRows);
  let sent = 0;
  if (env.DISCORD_WEBHOOK_URL) {
    const url = env.DISCORD_WEBHOOK_URL;
    try {
      for (const p of discordPayloads(header, rows, env.SITE_URL).slice(0, MAX_DISCORD_MESSAGES)) {
        await sendDiscord(url, p);
      }
      sent++;
    } catch (e) {
      console.error((e as Error).message);
    }
  }
  if (env.TELEGRAM_BOT_TOKEN) {
    const chats = await telegramChats(env.DB);
    const perChat = eventsPerChat(chats.length);
    for (const chat of chats) {
      const prefs = prefsOf({ ...chat, pref_free_only: chat.pref_free_only ?? 0 });
      const mine = rows.filter((r) => matchesPrefs(r, prefs));
      if (mine.length === 0) continue;
      try {
        await sendEvents(env, chat.chat_id, header, mine, perChat);
        sent++;
      } catch (e) {
        console.error(`chat ${chat.chat_id}: ${(e as Error).message}`);
      }
    }
  }
  return sent;
}

// How many events one run can send to every channel. Events over this number wait
// for the next run.
async function eventsPerRun(env: Env): Promise<number> {
  const limits: number[] = [];
  if (env.DISCORD_WEBHOOK_URL) limits.push(MAX_DISCORD_MESSAGES * DISCORD_EVENTS_PER_MESSAGE);
  if (env.TELEGRAM_BOT_TOKEN) {
    const chats = (await telegramChats(env.DB)).length;
    if (chats > 0) limits.push(eventsPerChat(chats));
  }
  return limits.length ? Math.min(...limits) : 0;
}

export async function notifyNew(env: Env, now = new Date()): Promise<number> {
  const today = todayJst(now);
  const all = await unnotifiedEvents(env.DB, today, MAX_ENRICH_ATTEMPTS);
  const rows = all.slice(0, await eventsPerRun(env));
  if (rows.length === 0) return 0;
  const header = rows.length < all.length
    ? `🆕 ${rows.length} of ${all.length} new Kyoto events`
    : `🆕 ${rows.length} new Kyoto event(s)`;
  const sent = await broadcast(env, header, rows);
  if (sent > 0) {
    const ids = rows.map((r) => r.event_id);
    await markNotified(env.DB, ids, now.toISOString());
  }
  return rows.length;
}

export async function weeklyDigest(env: Env, now = new Date()): Promise<number> {
  const today = todayJst(now);
  const end = addDays(today, 6);
  const starting = await eventsStarting(env.DB, today, end);
  const ending = await eventsEnding(env.DB, today, end);
  if (starting.length > 0) {
    await broadcast(env, `🗓️ Starting this week (${today} → ${end})`, starting);
  }
  if (ending.length > 0) {
    await broadcast(env, `⏳ Last chance: ending by ${end}`, ending);
  }
  return starting.length + ending.length;
}

export function isMondayJst(now = new Date()): boolean {
  return weekdayJst(now) === 1;
}
