import { describe, expect, it } from "vitest";
import type { EventRow } from "../src/db";
import { parseTranslation } from "../src/enrich";
import { discordMessages } from "../src/notify/discord";
import { chunk, toLine } from "../src/notify/format";
import { telegramMessages } from "../src/notify/telegram";
import { addDays, todayJst } from "../src/util/date";
import { applyFilters, matchesPrefs } from "../src/filters";
import { renderEvent } from "../src/web/render";

function row(over: Partial<EventRow> = {}): EventRow {
  return {
    event_id: 12541,
    title_ja: "コレクションルーム冬期【京都市京セラ美術館】",
    title_en: "Collection Room: Kyoto Lacquerware",
    title_en_source: "official",
    start_date: "2027-01-15",
    end_date: "2027-03-14",
    date_text_ja: "2027年1月15日（金）～3月14日（日）",
    category_ja: "アート／音楽／劇場",
    areas_ja: "哲学の道・岡崎",
    hours_ja: "10:00～18:00",
    hours_en: "10:00-18:00",
    closed_ja: null,
    closed_en: null,
    venue_ja: "京都市京セラ美術館",
    venue_en: "Kyoto City KYOCERA Museum of Art",
    access_ja: null,
    access_en: null,
    price_ja: "一般 520円",
    price_en: "Adults ¥520\nChildren free",
    is_free: 0,
    official_url: "https://kyotocity-kyocera.museum/",
    phone: "075-771-4334",
    source_url_en: null,
    summary_en: "A display of modern Kyoto lacquerware.",
    list_hash: null,
    detail_fetched_at: null,
    enriched_at: null,
    enrich_attempts: 0,
    first_seen: "2026-12-12T00:00:00Z",
    last_seen: "2026-12-12T00:00:00Z",
    notified_at: null,
    ...over,
  };
}

describe("toLine", () => {
  it("shows EN and JA, venue, area, price and links", () => {
    const l = toLine(row());
    expect(l.title).toBe("Collection Room: Kyoto Lacquerware");
    expect(l.body).toContain("🇯🇵 コレクションルーム冬期【京都市京セラ美術館】");
    expect(l.body).toContain(
      "📍 Kyoto City KYOCERA Museum of Art · Philosopher's Path / Okazaki",
    );
    expect(l.body).toContain("💴 Adults ¥520");
    expect(l.links.map((k) => k.label)).toEqual(["JA source", "Official site"]);
  });

  it("marks machine translation", () => {
    expect(toLine(row({ title_en_source: "mt" })).title).toMatch(/\(MT\)$/);
  });
});

describe("messages", () => {
  it("escapes HTML for Telegram", () => {
    const [m] = telegramMessages("Hi", [row({ title_en: "A <b> & C" })]);
    expect(m).toContain("A &lt;b&gt; &amp; C");
  });

  it("keeps each message under the limit", () => {
    const rows = Array.from({ length: 60 }, (_, i) => row({ event_id: i }));
    const messages = discordMessages("Header", rows);
    expect(messages.length).toBeGreaterThan(1);
    for (const m of messages) expect(m.length).toBeLessThanOrEqual(2000);
  });

  it("cuts a block that is longer than the limit", () => {
    const out = chunk("", ["x".repeat(50)], 20);
    expect(out[0].length).toBeLessThanOrEqual(20);
  });
});

describe("parseTranslation", () => {
  it("reads JSON inside prose", () => {
    const t = parseTranslation('Here: ```json\n{"title":"Daikon","summary":"Radish"}\n```');
    expect(t?.title).toBe("Daikon");
    expect(t?.venue).toBeNull();
  });

  it("accepts an object", () => {
    expect(parseTranslation({ title: "X", summary: "" })?.title).toBe("X");
  });

  it("rejects junk", () => {
    expect(parseTranslation("no json")).toBeNull();
    expect(parseTranslation({ venue: "only" })).toBeNull();
  });
});

describe("render", () => {
  it("filters by area, category and free", () => {
    const rows = [row(), row({ event_id: 2, areas_ja: "嵯峨・嵐山", is_free: 1 })];
    const byArea = { area: "嵯峨・嵐山", category: null, freeOnly: false };
    expect(applyFilters(rows, byArea).map((r) => r.event_id)).toEqual([2]);
    const freeOnly = { area: null, category: null, freeOnly: true };
    expect(applyFilters(rows, freeOnly)).toHaveLength(1);
  });

  it("drops a non-http official link", () => {
    const page = renderEvent(row({ official_url: "javascript:alert(1)" }));
    expect(page).not.toContain("javascript:");
  });
});

describe("dates", () => {
  it("uses Japan time", () => {
    expect(todayJst(new Date("2026-12-11T15:30:00Z"))).toBe("2026-12-12");
    expect(addDays("2026-12-31", 1)).toBe("2027-01-01");
  });
});
