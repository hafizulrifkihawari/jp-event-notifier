import type { Env } from "../config";
import type { EventRow } from "../db";
import { escapeHtml } from "../util/html";
import { chunk, toLine } from "./format";

const LIMIT = 4096;

function block(row: EventRow): string {
  const l = toLine(row);
  const links = l.links
    .map((k) => `<a href="${escapeHtml(k.url)}">${escapeHtml(k.label)}</a>`)
    .join(" | ");
  return [`<b>${escapeHtml(l.title)}</b>`, ...l.body.map(escapeHtml), links].join("\n");
}

export function telegramMessages(header: string, rows: EventRow[]): string[] {
  return chunk(`<b>${escapeHtml(header)}</b>`, rows.map(block), LIMIT);
}

export async function sendTelegram(env: Env, chatId: number, html: string): Promise<void> {
  const base = env.TELEGRAM_API_BASE || "https://api.telegram.org";
  const res = await fetch(`${base}/bot${env.TELEGRAM_BOT_TOKEN}/sendMessage`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      chat_id: chatId,
      text: html,
      parse_mode: "HTML",
      link_preview_options: { is_disabled: true },
    }),
  });
  if (!res.ok) throw new Error(`Telegram sendMessage -> ${res.status} ${await res.text()}`);
}
