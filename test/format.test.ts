import { describe, expect, it, vi } from "vitest";
import type { EventRow } from "../src/db";
import { cleanDescription, leaksExample, parseTitles, parseTranslation } from "../src/enrich";
import { discordPayloads } from "../src/notify/discord";
import { hasPhoto, toLine } from "../src/notify/format";
import { eventText, photoCaption, sendEvents } from "../src/notify/telegram";
import { addDays, nearestFirst, todayJst } from "../src/util/date";
import { applyFilters, matchesPrefs } from "../src/filters";
import { blurb, excerpt, renderEvent, renderHome, story } from "../src/web/render";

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
    description_ja: null,
    description_en: null,
    image_url: "https://ja.kyoto.travel/resource/event/12541-1.jpg",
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
    expect(eventText(row({ title_en: "A <b> & C" }))).toContain("A &lt;b&gt; &amp; C");
  });

  it("packs Discord embeds inside the limits, with a thumbnail", () => {
    const rows = Array.from({ length: 25 }, (_, i) => row({ event_id: i }));
    const payloads = discordPayloads("Header", rows);
    expect(payloads).toHaveLength(3);
    expect(payloads[0].content).toBe("## Header");
    expect(payloads[1].content).toBeUndefined();
    for (const p of payloads) {
      expect(p.embeds!.length).toBeLessThanOrEqual(10);
      const chars = p.embeds!.reduce((n, e) => n + e.title.length + e.description.length, 0);
      expect(chars).toBeLessThanOrEqual(6000);
    }
    const first = payloads[0].embeds![0];
    expect(first.thumbnail?.url).toBe("https://ja.kyoto.travel/resource/event/12541-1.jpg");
    expect(first.url).toBe("https://ja.kyoto.travel/event/single.php?event_id=0");
    expect(discordPayloads("H", [row({ image_url: null })])[0].embeds![0].thumbnail)
      .toBeUndefined();
  });

  it("keeps a Telegram photo caption under 1,024 characters", () => {
    const long = row({ summary_en: "<b>x</b> ".repeat(400) });
    const caption = photoCaption(long);
    expect(caption.length).toBeLessThanOrEqual(1024);
    expect(caption.startsWith("<b>Collection Room")).toBe(true);
    expect(caption).toContain('">Official site</a>');
    expect(caption).not.toContain("<b>x</b>");
  });

  it("links each event to its page on the website", () => {
    const site = "https://example.workers.dev";
    const page = `${site}/event/12541`;
    expect(toLine(row(), site).links[0]).toEqual({ label: "Details", url: page });
    expect(toLine(row()).links[0].label).toBe("JA source");
    expect(photoCaption(row(), site)).toContain(`<a href="${page}">Details</a>`);
    expect(eventText(row(), site)).toContain(`<a href="${page}">Details</a>`);
    const [first] = discordPayloads("H", [row()], site)[0].embeds!;
    expect(first.url).toBe(page);
    expect(first.description).toContain(`[Details](${page})`);
  });

  it("ignores the placeholder picture", () => {
    expect(hasPhoto(row())).toBe(true);
    expect(hasPhoto(row({ image_url: null }))).toBe(false);
    const placeholder = "https://ja.kyoto.travel/resource/common/noimage.jpg";
    expect(hasPhoto(row({ image_url: placeholder }))).toBe(false);
  });

  it("sends each event as its own Telegram message", async () => {
    const calls: { method: string; body: Record<string, unknown> }[] = [];
    vi.stubGlobal("fetch", async (url: string, init: RequestInit) => {
      const method = url.split("/").pop() as string;
      const body = JSON.parse(init.body as string);
      calls.push({ method, body });
      return method === "sendPhoto" && body.photo.includes("broken")
        ? new Response("bad image", { status: 400 })
        : new Response("{}");
    });
    const env = { TELEGRAM_BOT_TOKEN: "t", TELEGRAM_API_BASE: "https://tg.test" } as never;
    const rows = [
      row({ event_id: 1 }),
      row({ event_id: 2, image_url: null }),
      row({ event_id: 3, image_url: "https://ja.kyoto.travel/broken.jpg" }),
      row({ event_id: 4 }),
    ];
    await sendEvents(env, 7, "Header", rows, 3, { gapMs: 0, more: "<b>site</b>" });
    vi.unstubAllGlobals();
    expect(calls.map((c) => c.method)).toEqual([
      "sendMessage", // header
      "sendPhoto", // event 1
      "sendMessage", // event 2 has no photo
      "sendPhoto", // event 3: Telegram cannot load the image
      "sendMessage", // event 3 as text
      "sendMessage", // "and 1 more"
    ]);
    expect(calls[1].body.photo).toBe(rows[0].image_url);
    expect(calls[4].body.text).toContain("Collection Room");
    expect(calls[5].body.text).toBe("…and 1 more. <b>site</b>");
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

describe("parseTitles", () => {
  it("keeps only the requested ids with a title", () => {
    const raw = 'Sure! {"1": "Hozu River Boat Ride", "2": "", "9": "extra"}';
    const out = parseTitles(raw, [1, 2, 3]);
    expect([...out]).toEqual([[1, "Hozu River Boat Ride"]]);
  });

  it("returns nothing for junk", () => {
    expect(parseTitles("no json here", [1]).size).toBe(0);
  });

  it("spots a prompt example copied into an unrelated title", () => {
    const ja = "大福梅の授与【北野天満宮】";
    expect(leaksExample(ja, "Great Fortune Plum (Hozu River) (Kitano Tenmangu)")).toBe(true);
    expect(leaksExample("保津川下り", "Hozu River Boat Ride")).toBe(false);
  });
});

describe("render", () => {
  it("shows a lazy thumbnail and the English title first", () => {
    const page = renderHome([row()], [], "2026-12-12", 14, null);
    expect(page).toContain('class="thumb" src="https://ja.kyoto.travel/resource/event/12541-1.jpg"');
    expect(page).toContain('loading="lazy"');
    expect(page).toContain('referrerpolicy="no-referrer"');
    expect(page.indexOf("Collection Room")).toBeLessThan(page.indexOf("コレクションルーム"));
  });

  it("shows a large image with credit on the event page", () => {
    const page = renderEvent(row());
    expect(page).toContain('<figure class="hero">');
    expect(page).toContain("Photo: <a");
    const noImage = renderEvent(row({ image_url: null }));
    expect(noImage).not.toContain('<figure class="hero">');
    expect(noImage).not.toContain("<img");
  });

  it("filters by area, category and free", () => {
    const rows = [row(), row({ event_id: 2, areas_ja: "嵯峨・嵐山", is_free: 1 })];
    const byArea = { area: "嵯峨・嵐山", category: null, freeOnly: false };
    expect(applyFilters(rows, byArea).map((r) => r.event_id)).toEqual([2]);
    const freeOnly = { area: null, category: null, freeOnly: true };
    expect(applyFilters(rows, freeOnly)).toHaveLength(1);
  });

  it("treats the source site's no-image picture as no picture", () => {
    const noImage = "https://ja.kyoto.travel/img/common/noimage_170x170.png";
    const page = renderHome([row({ image_url: noImage })], [], "2026-12-12", 14, null);
    expect(page).not.toContain("noimage");
  });

  it("describes an event without a summary from its list data", () => {
    const text = blurb(row({ summary_en: null, hours_en: null, hours_ja: null }));
    expect(text).toContain("in Philosopher's Path / Okazaki, from 15 Jan. 2027 to 14 Mar. 2027.");
    expect(text).toContain("Venue: Kyoto City KYOCERA Museum of Art.");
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

  it("puts the nearest start date first, then the nearest end date", () => {
    const rows = [
      row({ event_id: 1, start_date: "2026-10-01", end_date: "2027-03-01" }),
      row({ event_id: 2, start_date: "2026-12-10", end_date: "2027-03-01" }),
      row({ event_id: 3, start_date: "2026-12-10", end_date: "2026-12-14" }),
      row({ event_id: 4, start_date: "2026-12-13", end_date: null }),
      row({ event_id: 5, start_date: null, end_date: null }),
    ];
    const ids = nearestFirst(rows, "2026-12-12").map((r) => r.event_id);
    expect(ids).toEqual([4, 3, 2, 1, 5]);
  });
});

describe("full description", () => {
  it("cleans a model reply", () => {
    expect(cleanDescription("Here is the translation:\n\n\"Line one.\nLine two.\"")).toBe(
      "Line one.\nLine two.",
    );
    expect(cleanDescription("```\nText.\n```")).toBe("Text.");
    expect(cleanDescription("")).toBeNull();
    expect(cleanDescription("ピーターラビットのおはなしをしょうかいします")).toBeNull();
    expect(cleanDescription("保津峡の景観を堪能できる観光列車です。春には桜、夏には新緑。")).toBeNull();
    expect(cleanDescription("Visit Kiyomizu-dera (清水寺) in spring.")).toBe(
      "Visit Kiyomizu-dera (清水寺) in spring.",
    );
  });

  it("shows the English story first, with the Japanese text behind a toggle", () => {
    const html = story(row({ description_en: "First <part>.\nSecond part.", description_ja: "説明" }));
    expect(html).toContain('<div class="story" lang="en"><p>First &lt;part&gt;.<br>Second part.</p>');
    expect(html).toContain('<div class="story" lang="ja" hidden><p>説明</p></div>');
    expect(html).toContain("data-story-toggle");
    expect(html).toContain("(MT)");
    expect(story(row({ description_en: "One.\n\nTwo." }))).toContain("<p>One.</p><p>Two.</p>");
  });

  it("has no toggle without the Japanese text", () => {
    const html = story(row({ description_en: "Only English." }));
    expect(html).not.toContain("data-story-toggle");
    expect(html).not.toContain('lang="ja"');
  });

  it("shows the Japanese story until the translation is ready", () => {
    const html = story(row({ description_ja: "冬の工芸品を紹介します。" }));
    expect(html).toContain("not ready yet");
    expect(html).toContain('<div class="story" lang="ja"><p>冬の工芸品を紹介します。</p></div>');
    expect(story(row())).toBe("");
  });

  it("puts the story on the event page", () => {
    const html = renderEvent(row({ description_en: "Lacquer boxes from the Edo period." }), null);
    expect(html).toContain("Lacquer boxes from the Edo period.");
  });

  it("cuts an excerpt at a word end", () => {
    expect(excerpt("alpha beta gamma delta", 15)).toBe("alpha beta…");
    expect(excerpt("short", 12)).toBe("short");
    expect(excerpt(null, 12)).toBeNull();
  });
});
