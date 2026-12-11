import { decodeEntities } from "../src/util/html";
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { isFree, parseDetail } from "../src/scrape/jaDetail";
import { parseList } from "../src/scrape/jaList";
import { parseEnApi } from "../src/scrape/enApi";

const fixture = (name: string) =>
  readFileSync(`test/fixtures/${name}`, "utf8");

describe("parseList", () => {
  const page = parseList(fixture("ja-list.html"));

  it("reads the result cards and the total", () => {
    expect(page.total).toBe(3);
    expect(page.items.map((i) => i.eventId)).toEqual([901, 902, 903]);
  });

  it("reads one card", () => {
    expect(page.items[0]).toMatchObject({
      titleJa: "テスト寺 冬の行事&茶会【テスト寺】",
      startDate: "2026-12-12",
      endDate: "2026-12-12",
      dateTextJa: "2026年12月12日（土）",
      categoryJa: "伝統行事",
      areasJa: ["三十三間堂・東福寺"],
    });
  });

  it("reads the image as an absolute URL", () => {
    expect(page.items[0].imageUrl).toBe("https://ja.kyoto.travel/resource/event/901-1.jpg");
    expect(page.items[1].imageUrl).toBe("https://ja.kyoto.travel/resource/event/902-1.png");
    expect(page.items[2].imageUrl).toBeNull();
  });

  it("reads several areas and fills a missing end date", () => {
    expect(page.items[1].areasJa).toEqual(["哲学の道・岡崎", "祇園・清水寺"]);
    expect(page.items[2].endDate).toBe("2026-12-20");
    expect(page.items[2].areasJa).toEqual([]);
  });
});

describe("parseDetail", () => {
  const d = parseDetail(fixture("ja-detail.html"));

  it("reads the basic fields", () => {
    expect(d.titleJa).toBe("テスト美術館 冬の特集展示");
    expect(d.dateTextJa).toBe("2026年12月1日（火）～2027年2月28日（日）");
    expect(d.hoursJa).toBe("10:00～17:00（入場は16:30まで）");
    expect(d.venueJa).toBe("テスト美術館 本館1階");
    expect(d.accessJa).toContain("テスト前");
    expect(d.closedJa).toBe("休館日：月曜日");
    expect(d.officialUrl).toBe("https://example.com/exhibit?a=1&b=2");
    expect(d.phone).toBe("000-000-0000");
    expect(d.descriptionJa).toBe("テスト用の説明文です。\n冬の工芸品を紹介します。");
  });

  it("reads the price", () => {
    expect(d.priceJa).toBe("一般：1,000円\n高校生以下：無料");
    expect(isFree(d.priceJa)).toBe(false);
  });
});

describe("isFree", () => {
  it("is true only for free with no yen amount", () => {
    expect(isFree("無料")).toBe(true);
    expect(isFree("拝観料 500円")).toBe(false);
    expect(isFree(null)).toBeNull();
  });
});

describe("parseEnApi", () => {
  it("maps the slug to the event id", () => {
    const out = parseEnApi([
      {
        slug: "2498",
        link: "https://kyoto.travel/en/event/2498/",
        title: { rendered: "First Kobo Market of the Year &#8211; Toji" },
      },
      { slug: "not-a-number", link: "x", title: { rendered: "skip" } },
    ]);
    expect(out).toEqual([
      {
        eventId: 2498,
        titleEn: "First Kobo Market of the Year – Toji",
        url: "https://kyoto.travel/en/event/2498/",
      },
    ]);
  });
});

describe("decodeEntities", () => {
  it("decodes typographic entities", () => {
    expect(decodeEntities("&ldquo;Zen&rdquo;&hellip; &yen;500 Peter Rabbit&trade;")).toBe(
      "“Zen”… ¥500 Peter Rabbit™",
    );
  });
});
