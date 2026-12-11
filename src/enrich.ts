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
- Romanize every place name from its own Japanese reading (保津川 -> "Hozu River").
  Never replace a name with a different, better-known place. If you are not sure
  of a reading, keep the Japanese name.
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

const DESCRIPTION_INPUT_CHARS = 4000;

const DESCRIPTION_PROMPT = `You translate the description of a Kyoto event from Japanese
to natural English for a visitor.
Rules:
- Translate the whole text. Do not shorten it, summarize it or add to it.
- Keep every date, time, price, name, condition and note.
- Romanize place and personal names from their own Japanese reading. Use the common
  English name of a place when one exists. If you are not sure of a reading, keep the
  Japanese name.
- Keep the paragraph breaks. Write yen as "¥520".
- Reply with the English text only: no title, no preface, no notes.`;

// Models sometimes start with a preface or wrap the text in quotes or fences.
export function cleanDescription(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  let t = raw.trim().replace(/^```[a-z]*\n?|```$/g, "").trim();
  t = t.replace(/^(here is|here's|sure|translation)[^\n]*:\s*\n+/i, "").trim();
  if (t.length > 1 && t.startsWith('"') && t.endsWith('"')) t = t.slice(1, -1).trim();
  t = t.replace(/\n{3,}/g, "\n\n");
  if (t === "") return null;
  // A reply that is still mostly Japanese is not a translation.
  const ja = t.match(/[\u3040-\u30ff\u3400-\u9fff]/g)?.length ?? 0;
  return ja > t.length * 0.15 ? null : t;
}

export async function translateDescription(
  ai: Ai,
  model: string,
  descriptionJa: string,
): Promise<string | null> {
  const out = (await ai.run(model as Parameters<Ai["run"]>[0], {
    messages: [
      { role: "system", content: DESCRIPTION_PROMPT },
      { role: "user", content: descriptionJa.slice(0, DESCRIPTION_INPUT_CHARS) },
    ],
    max_tokens: 1800,
    temperature: 0.2,
  })) as { response?: unknown };
  return cleanDescription(out?.response);
}

export const TITLES_PER_CALL = 40;

const TITLES_PROMPT = `You translate Kyoto event titles from Japanese to natural English.
The input is a JSON object that maps an id to a Japanese title.
Reply with one JSON object only, with the same ids, that maps each id to the English title.
Rules:
- Romanize every place name from its own Japanese reading (保津川 -> "Hozu River",
  八瀬比叡山口駅 -> "Yase-Hieizanguchi Station"). Use the common English name when one
  exists (清水寺 -> "Kiyomizu-dera Temple"). Never use a different, better-known place.
- Romanize personal names (東 亮汰 -> "Azuma Ryota"). Never translate the meaning of a
  name. If you do not know the reading of a name, keep it in Japanese.
- Text already in English or romaji stays the same.
- Translate the venue in 【】 and put it at the end in parentheses:
  "かぼちゃ供養【矢田寺】" -> "Pumpkin Memorial Service (Yata-dera Temple)".
- Translate only what the title says. Do not add or guess dates, years or meanings.`;

// Names from the prompt's examples. The model sometimes copies one into an
// unrelated title, so such a title is dropped and translated again later.
const EXAMPLE_NAMES: [ja: string, en: string][] = [
  ["保津", "Hozu"],
  ["八瀬", "Yase"],
  ["亮汰", "Azuma Ryota"],
  ["矢田寺", "Yata-dera"],
  ["清水寺", "Kiyomizu"],
];

export function leaksExample(titleJa: string, titleEn: string): boolean {
  return EXAMPLE_NAMES.some(([ja, en]) => titleEn.includes(en) && !titleJa.includes(ja));
}

// Returns only the ids that came back with a usable title.
export function parseTitles(raw: unknown, ids: number[]): Map<number, string> {
  const out = new Map<number, string>();
  let obj: unknown = raw;
  if (typeof raw === "string") {
    const m = /\{[\s\S]*\}/.exec(raw);
    if (!m) return out;
    try {
      obj = JSON.parse(m[0]);
    } catch {
      return out;
    }
  }
  if (!obj || typeof obj !== "object") return out;
  const o = obj as Record<string, unknown>;
  for (const id of ids) {
    const title = str(o[String(id)]);
    if (title && title.length <= 300) out.set(id, title);
  }
  return out;
}

export async function translateTitles(
  ai: Ai,
  model: string,
  jobs: { event_id: number; title_ja: string }[],
): Promise<Map<number, string>> {
  const input = Object.fromEntries(jobs.map((j) => [j.event_id, j.title_ja]));
  const out = (await ai.run(model as Parameters<Ai["run"]>[0], {
    messages: [
      { role: "system", content: TITLES_PROMPT },
      { role: "user", content: JSON.stringify(input) },
    ],
    max_tokens: 2500,
    temperature: 0.1,
  })) as { response?: unknown };
  const titles = parseTitles(out?.response, jobs.map((j) => j.event_id));
  for (const j of jobs) {
    const en = titles.get(j.event_id);
    if (en && leaksExample(j.title_ja, en)) titles.delete(j.event_id);
  }
  return titles;
}
