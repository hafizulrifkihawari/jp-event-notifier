import type { Env } from "../config";
import type { EventRow } from "../db";
import { escapeHtml } from "../util/html";
import { chunk, toLine } from "./format";

const LIMIT = 4096;
const CAPTION_LIMIT = 1024;

function linksHtml(row: EventRow): string {
  return toLine(row)
    .links.map((k) => `<a href="${escapeHtml(k.url)}">${escapeHtml(k.label)}</a>`)
    .join(" | ");
}

function block(row: EventRow): string {
  const l = toLine(row);
  return [`<b>${escapeHtml(l.title)}</b>`, ...l.body.map(escapeHtml), linksHtml(row)].join("\n");
}

export function telegramMessages(header: string, rows: EventRow[]): string[] {
  return chunk(`<b>${escapeHtml(header)}</b>`, rows.map(block), LIMIT);
}

// A photo caption holds at most 1,024 characters. The body text is cut first,
// so the HTML tags of the title and the links stay whole.
export function photoCaption(row: EventRow): string {
  const l = toLine(row);
  const title = `<b>${escapeHtml(l.title)}</b>`;
  const links = linksHtml(row);
  const room = CAPTION_LIMIT - title.length - links.length - 2;
  let body = l.body.join("\n");
  while (body.length > 0 && escapeHtml(body).length > room) {
    body = `${body.slice(0, Math.max(0, body.length - 20)).trimEnd()}…`;
    if (body === "…") body = "";
  }
  return [title, escapeHtml(body), links].filter(Boolean).join("\n");
}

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

// Telegram downloads the photo from the URL itself.
export async function sendTelegramPhoto(env: Env, chatId: number, row: EventRow) {
  await call(env, "sendPhoto", {
    chat_id: chatId,
    photo: row.image_url,
    caption: photoCaption(row),
    parse_mode: "HTML",
  });
}
