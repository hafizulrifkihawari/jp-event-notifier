import { prefsOf } from "../auth/db";
import { MAX_ENRICH_ATTEMPTS, type Env } from "../config";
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
import { discordMessages, sendDiscord } from "./discord";
import { sendTelegram, telegramMessages } from "./telegram";

const MAX_MESSAGES_PER_CHANNEL = 8;

// Sends to every channel. Returns how many channels got the message.
export async function broadcast(env: Env, header: string, rows: EventRow[]): Promise<number> {
  let sent = 0;
  if (env.DISCORD_WEBHOOK_URL) {
    const url = env.DISCORD_WEBHOOK_URL;
    try {
      for (const m of discordMessages(header, rows).slice(0, MAX_MESSAGES_PER_CHANNEL)) {
        await sendDiscord(url, m);
      }
      sent++;
    } catch (e) {
      console.error((e as Error).message);
    }
  }
  if (env.TELEGRAM_BOT_TOKEN) {
    const token = env.TELEGRAM_BOT_TOKEN;
    for (const chat of await telegramChats(env.DB)) {
      const prefs = prefsOf({ ...chat, pref_free_only: chat.pref_free_only ?? 0 });
      const mine = rows.filter((r) => matchesPrefs(r, prefs));
      if (mine.length === 0) continue;
      const messages = telegramMessages(header, mine).slice(0, MAX_MESSAGES_PER_CHANNEL);
      try {
        for (const m of messages) await sendTelegram(env, chat.chat_id, m);
        sent++;
      } catch (e) {
        console.error(`chat ${chat.chat_id}: ${(e as Error).message}`);
      }
    }
  }
  return sent;
}

export async function notifyNew(env: Env, now = new Date()): Promise<number> {
  const today = todayJst(now);
  const rows = await unnotifiedEvents(env.DB, today, MAX_ENRICH_ATTEMPTS);
  if (rows.length === 0) return 0;
  const sent = await broadcast(env, `🆕 ${rows.length} new Kyoto event(s)`, rows);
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
