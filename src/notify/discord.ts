import type { EventRow } from "../db";
import { toLine } from "./format";

// Discord limits: 10 embeds and 6,000 embed characters for each message.
const EMBEDS_PER_MESSAGE = 10;
const CHARS_PER_MESSAGE = 5500;
const DESCRIPTION_MAX = 1000;

export interface DiscordEmbed {
  title: string;
  url: string;
  description: string;
  color: number;
  thumbnail?: { url: string };
}

export interface DiscordPayload {
  content?: string;
  embeds?: DiscordEmbed[];
}

const cut = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

export function toEmbed(row: EventRow, siteUrl?: string): DiscordEmbed {
  const l = toLine(row, siteUrl);
  const links = l.links.map((k) => `[${k.label}](${k.url})`).join(" | ");
  const text = cut(l.body.join("\n"), DESCRIPTION_MAX - links.length - 1);
  const embed: DiscordEmbed = {
    title: cut(l.title, 256),
    url: l.url,
    description: `${text}\n${links}`,
    color: 0xb4002d,
  };
  if (l.imageUrl) embed.thumbnail = { url: l.imageUrl };
  return embed;
}

const size = (e: DiscordEmbed) => e.title.length + e.description.length;

// One embed for each event. The header goes with the first message only.
export function discordPayloads(
  header: string,
  rows: EventRow[],
  siteUrl?: string,
): DiscordPayload[] {
  const out: DiscordPayload[] = [];
  let embeds: DiscordEmbed[] = [];
  let chars = 0;
  for (const embed of rows.map((r) => toEmbed(r, siteUrl))) {
    if (embeds.length === EMBEDS_PER_MESSAGE || chars + size(embed) > CHARS_PER_MESSAGE) {
      out.push({ embeds });
      embeds = [];
      chars = 0;
    }
    embeds.push(embed);
    chars += size(embed);
  }
  if (embeds.length) out.push({ embeds });
  if (out.length) out[0].content = `## ${header}`;
  return out;
}

export async function sendDiscord(
  webhookUrl: string,
  message: string | DiscordPayload,
): Promise<void> {
  const payload = typeof message === "string" ? { content: message } : message;
  const res = await fetch(webhookUrl, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...payload, allowed_mentions: { parse: [] } }),
  });
  if (!res.ok) throw new Error(`Discord webhook -> ${res.status} ${await res.text()}`);
}
