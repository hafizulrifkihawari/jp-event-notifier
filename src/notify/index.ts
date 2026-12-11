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
import { escapeHtml } from "../util/html";
import { discordPayloads, sendDiscord } from "./discord";
import { sendTelegram, sendTelegramPhoto, telegramMessages } from "./telegram";

const MAX_MESSAGES_PER_CHANNEL = 8;
// Free plan: 50 subrequests per run. Each photo is one request, so all chats
// share this budget.
const PHOTO_BUDGET = 30;
const MAX_PHOTOS_PER_CHAT = 10;

interface BroadcastOptions {
  // Send each event as a Telegram photo with a caption, when it has an image.
  photos?: boolean;
}

async function sendToChat(
  env: Env,
  chatId: number,
  header: string,
  rows: EventRow[],
  maxPhotos: number,
): Promise<void> {
  const withPhoto = rows.filter((r) => r.image_url).slice(0, maxPhotos);
  const ids = new Set(withPhoto.map((r) => r.event_id));
  const rest = rows.filter((r) => !ids.has(r.event_id));

  if (withPhoto.length === 0) {
    for (const m of telegramMessages(header, rows).slice(0, MAX_MESSAGES_PER_CHANNEL)) {
      await sendTelegram(env, chatId, m);
    }
    return;
  }
  await sendTelegram(env, chatId, `<b>${escapeHtml(header)}</b>`);
  for (const row of withPhoto) {
    try {
      await sendTelegramPhoto(env, chatId, row);
    } catch (e) {
      // Telegram could not load the image, so the event goes out as text.
      console.error(`photo ${row.event_id}: ${(e as Error).message}`);
      rest.unshift(row);
    }
  }
  if (rest.length) {
    const more = telegramMessages("More events", rest).slice(0, MAX_MESSAGES_PER_CHANNEL);
    for (const m of more) await sendTelegram(env, chatId, m);
  }
}

// Sends to every channel. Returns how many channels got the message.
export async function broadcast(
  env: Env,
  header: string,
  allRows: EventRow[],
  options: BroadcastOptions = {},
): Promise<number> {
  const rows = withImages(env, allRows);
  let sent = 0;
  if (env.DISCORD_WEBHOOK_URL) {
    const url = env.DISCORD_WEBHOOK_URL;
    try {
      for (const p of discordPayloads(header, rows).slice(0, MAX_MESSAGES_PER_CHANNEL)) {
        await sendDiscord(url, p);
      }
      sent++;
    } catch (e) {
      console.error((e as Error).message);
    }
  }
  if (env.TELEGRAM_BOT_TOKEN) {
    const chats = await telegramChats(env.DB);
    const perChat = options.photos
      ? Math.min(MAX_PHOTOS_PER_CHAT, Math.floor(PHOTO_BUDGET / Math.max(1, chats.length)))
      : 0;
    for (const chat of chats) {
      const prefs = prefsOf({ ...chat, pref_free_only: chat.pref_free_only ?? 0 });
      const mine = rows.filter((r) => matchesPrefs(r, prefs));
      if (mine.length === 0) continue;
      try {
        await sendToChat(env, chat.chat_id, header, mine, perChat);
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
  const header = `🆕 ${rows.length} new Kyoto event(s)`;
  const sent = await broadcast(env, header, rows, { photos: true });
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
