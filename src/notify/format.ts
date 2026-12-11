import { areaEn, categoryEn } from "../config";
import type { EventRow } from "../db";
import { detailUrl } from "../scrape/jaDetail";
import { formatRange } from "../util/date";

export interface Line {
  title: string;
  url: string;
  imageUrl: string | null;
  body: string[];
  links: { label: string; url: string }[];
}

export function firstLine(s: string | null): string | null {
  if (!s) return null;
  return s.split("\n").find((l) => l.trim() !== "")?.trim() ?? null;
}

export function areasLabel(areasJa: string | null): string | null {
  if (!areasJa) return null;
  return areasJa
    .split(",")
    .filter(Boolean)
    .map((a) => areaEn(a) ?? a)
    .join(", ");
}

export function priceLabel(row: EventRow): string | null {
  if (row.is_free === 1) return "Free";
  return firstLine(row.price_en) ?? firstLine(row.price_ja);
}

// One event in a message. Machine-translated titles are marked "(MT)".
export function toLine(row: EventRow): Line {
  const mt = row.title_en_source === "mt" ? " (MT)" : "";
  const title = row.title_en ? `${row.title_en}${mt}` : row.title_ja;
  const body: string[] = [];
  if (row.title_en) body.push(`🇯🇵 ${row.title_ja}`);
  body.push(`📅 ${formatRange(row.start_date, row.end_date)}`);

  const venue = row.venue_en ?? row.venue_ja;
  const where = [venue, areasLabel(row.areas_ja)].filter(Boolean).join(" · ");
  if (where) body.push(`📍 ${where}`);

  const price = priceLabel(row);
  if (price) body.push(`💴 ${price}`);

  const category = categoryEn(row.category_ja) ?? row.category_ja;
  if (category) body.push(`🏷️ ${category}`);
  if (row.summary_en) body.push(row.summary_en);

  const links = [{ label: "JA source", url: detailUrl(row.event_id) }];
  if (row.source_url_en) links.push({ label: "EN source", url: row.source_url_en });
  if (row.official_url) links.push({ label: "Official site", url: row.official_url });
  const url = row.source_url_en ?? detailUrl(row.event_id);
  return { title, url, imageUrl: row.image_url, body, links };
}

// Splits blocks into messages under the channel's length limit.
export function chunk(header: string, blocks: string[], limit: number): string[] {
  const out: string[] = [];
  let current = header;
  for (const block of blocks) {
    const piece = block.length > limit - 10 ? `${block.slice(0, limit - 11)}…` : block;
    if (current.length + piece.length + 2 > limit) {
      out.push(current);
      current = piece;
    } else {
      current = current ? `${current}\n\n${piece}` : piece;
    }
  }
  if (current) out.push(current);
  return out;
}
