import type { EventRow } from "./db";

export interface Translation {
  title: string | null;
  venue: string | null;
  hours: string | null;
  closed: string | null;
  access: string | null;
  price: string | null;
  summary: string | null;
}

const MAX_DESCRIPTION_CHARS = 1500;

const SYSTEM_PROMPT = `You translate Kyoto event listings from Japanese to natural English.
Reply with one JSON object only, with these string keys:
"title", "venue", "hours", "closed", "access", "price", "summary".
Rules:
- Keep proper nouns in romaji with the common English name when one exists
  (for example 清水寺 -> "Kiyomizu-dera Temple").
- Keep every price amount and condition. Write yen as "¥520".
- "summary" is your own 1-2 sentence description of the event for a visitor.
  Do not copy the source text.
- Use null for a field whose input is empty.`;

export function buildPrompt(row: EventRow, descriptionJa: string | null): string {
  const fields = {
    title: row.title_ja,
    venue: row.venue_ja,
    hours: row.hours_ja,
    closed: row.closed_ja,
    access: row.access_ja,
    price: row.price_ja,
    description: descriptionJa?.slice(0, MAX_DESCRIPTION_CHARS) ?? null,
  };
  return JSON.stringify(fields, null, 1);
}

function str(v: unknown): string | null {
  return typeof v === "string" && v.trim() !== "" ? v.trim() : null;
}

// Models sometimes wrap the JSON in prose or code fences.
export function parseTranslation(raw: unknown): Translation | null {
  let obj: unknown = raw;
  if (typeof raw === "string") {
    const m = /\{[\s\S]*\}/.exec(raw);
    if (!m) return null;
    try {
      obj = JSON.parse(m[0]);
    } catch {
      return null;
    }
  }
  if (!obj || typeof obj !== "object") return null;
  const o = obj as Record<string, unknown>;
  const t: Translation = {
    title: str(o.title),
    venue: str(o.venue),
    hours: str(o.hours),
    closed: str(o.closed),
    access: str(o.access),
    price: str(o.price),
    summary: str(o.summary),
  };
  return t.title || t.summary ? t : null;
}

export async function translateEvent(
  ai: Ai,
  model: string,
  row: EventRow,
  descriptionJa: string | null,
): Promise<Translation | null> {
  const out = (await ai.run(model as Parameters<Ai["run"]>[0], {
    messages: [
      { role: "system", content: SYSTEM_PROMPT },
      { role: "user", content: buildPrompt(row, descriptionJa) },
    ],
    max_tokens: 700,
    temperature: 0.2,
  })) as { response?: unknown };
  return parseTranslation(out?.response);
}
