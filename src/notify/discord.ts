import type { EventRow } from "../db";
import { chunk, toLine } from "./format";

const LIMIT = 2000;

// Angle brackets around a URL stop Discord from adding a link preview.
function block(row: EventRow): string {
  const l = toLine(row);
  const links = l.links.map((k) => `[${k.label}](<${k.url}>)`).join(" | ");
  return [`**${l.title}**`, ...l.body, links].join("\n");
}

export function discordMessages(header: string, rows: EventRow[]): string[] {
  return chunk(`## ${header}`, rows.map(block), LIMIT);
}

export async function sendDiscord(webhookUrl: string, content: string): Promise<void> {
  const res = await fetch(webhookUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ content, allowed_mentions: { parse: [] } }),
  });
  if (!res.ok) throw new Error(`Discord webhook -> ${res.status} ${await res.text()}`);
}
