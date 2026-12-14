import type { Env } from "../config";
import type { EventRow } from "../db";
import { escapeHtml } from "../util/html";
import { hasPhoto, toLine } from "./format";

const TEXT_LIMIT = 4096;
const CAPTION_LIMIT = 1024;
// Telegram slows a chat that gets many messages in a burst.
const GAP_MS = 300;

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

function linksHtml(row: EventRow, siteUrl?: string): string {
  return toLine(row, siteUrl)
    .links.map((k) => `<a href="${escapeHtml(k.url)}">${escapeHtml(k.label)}</a>`)
    .join(" | ");
}

// The body text is cut first, so the HTML tags of the title and the links stay whole.
function fit(row: EventRow, limit: number, siteUrl?: string): string {
  const l = toLine(row, siteUrl);
  const title = `<b>${escapeHtml(l.title)}</b>`;
  const links = linksHtml(row, siteUrl);
  const room = limit - title.length - links.length - 2;
  let body = l.body.join("\n");
  while (body.length > 0 && escapeHtml(body).length > room) {
    body = `${body.slice(0, Math.max(0, body.length - 20)).trimEnd()}…`;
    if (body === "…") body = "";
  }
  return [title, escapeHtml(body), links].filter(Boolean).join("\n");
}

// A photo caption holds at most 1,024 characters.
export const photoCaption = (row: EventRow, siteUrl?: string): string =>
  fit(row, CAPTION_LIMIT, siteUrl);
export const eventText = (row: EventRow, siteUrl?: string): string =>
  fit(row, TEXT_LIMIT, siteUrl);

async function call(env: Env, method: string, body: Record<string, unknown>): Promise<void> {
  const base = env.TELEGRAM_API_BASE || "https://api.telegram.org";
  const res = await fetch(`${base}/bot${env.TELEGRAM_BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body),
  });
  if (!res.ok) throw new Error(`Telegram ${method} -> ${res.status} ${await res.text()}`);
}

export async function sendTelegram(env: Env, chatId: number, html: string): Promise<void> {
  await call(env, "sendMessage", {
    chat_id: chatId,
    text: html,
    parse_mode: "HTML",
    link_preview_options: { is_disabled: true },
  });
}

// One event is one message: a photo with a caption, or text when there is no photo.
// Telegram downloads the photo from the URL itself. If it cannot, the text goes out.
async function sendEvent(env: Env, chatId: number, row: EventRow): Promise<void> {
  if (hasPhoto(row)) {
    try {
      await call(env, "sendPhoto", {
        chat_id: chatId,
        photo: row.image_url,
        caption: photoCaption(row, env.SITE_URL),
        parse_mode: "HTML",
      });
      return;
    } catch (e) {
      console.error(`photo ${row.event_id}: ${(e as Error).message}`);
    }
  }
  await sendTelegram(env, chatId, eventText(row, env.SITE_URL));
}

interface SendOptions {
  // HTML that the bot adds to the "and N more" note.
  more?: string;
  gapMs?: number;
}

// A header, then one message for each of the first `max` events.
export async function sendEvents(
  env: Env,
  chatId: number,
  header: string,
  rows: EventRow[],
  max: number,
  options: SendOptions = {},
): Promise<void> {
  const gap = options.gapMs ?? GAP_MS;
  await sendTelegram(env, chatId, `<b>${escapeHtml(header)}</b>`);
  const shown = rows.slice(0, max);
  for (const row of shown) {
    await sleep(gap);
    await sendEvent(env, chatId, row);
  }
  const left = rows.length - shown.length;
  if (left > 0) {
    await sleep(gap);
    const note = `…and ${left} more.${options.more ? ` ${options.more}` : ""}`;
    await sendTelegram(env, chatId, note);
  }
}
