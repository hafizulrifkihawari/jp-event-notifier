import { JA_BASE, LIST_PAGE_SIZE } from "../config";
import { decodeEntities, hash, htmlToText } from "../util/html";

export interface ListItem {
  eventId: number;
  titleJa: string;
  startDate: string | null;
  endDate: string | null;
  dateTextJa: string | null;
  categoryJa: string | null;
  areasJa: string[];
  imageUrl: string | null;
  listHash: string;
}

export interface ListPage {
  items: ListItem[];
  total: number | null;
}

export function listUrl(periodStart: string, periodEnd: string, page: number): string {
  const params = new URLSearchParams({
    category_id: "0",
    period_start: periodStart,
    period_end: periodEnd,
    display_count: String(LIST_PAGE_SIZE),
    display_type: "list",
    display_order: "open_date",
    search_flg: "1",
    page: String(page),
  });
  return `${JA_BASE}/event/index.php?${params}`;
}

const CARD_START =
  /<li class="item" data-is_finished="(\d*)" data-begin_date="([^"]*)" data-end_date="([^"]*)">/g;

function datePart(value: string): string | null {
  const m = /^(\d{4}-\d{2}-\d{2})/.exec(value);
  return m ? m[1] : null;
}

function firstText(re: RegExp, html: string): string | null {
  const m = re.exec(html);
  return m ? htmlToText(m[1]) : null;
}

// Parses the search-result cards. The "pickup" cards at the top of the page
// have empty date attributes, so they are skipped.
export function parseList(html: string): ListPage {
  const starts = [...html.matchAll(CARD_START)];
  const items: ListItem[] = [];
  const seen = new Set<number>();

  for (let i = 0; i < starts.length; i++) {
    const m = starts[i];
    const startDate = datePart(m[2]);
    if (!startDate) continue;

    const from = m.index! + m[0].length;
    const to = i + 1 < starts.length ? starts[i + 1].index! : html.length;
    const card = html.slice(from, to);

    const titleMatch =
      /<h3 class="tit"><a href="\/event\/single\.php\?event_id=(\d+)"[^>]*>([\s\S]*?)<\/a>/.exec(
        card,
      );
    if (!titleMatch) continue;
    const eventId = Number(titleMatch[1]);
    if (seen.has(eventId)) continue;
    seen.add(eventId);

    const titleJa = htmlToText(titleMatch[2]);
    const endDate = datePart(m[3]) ?? startDate;
    const dateTextJa = firstText(/<p class="time">([\s\S]*?)<\/p>/, card);
    const categoryJa = firstText(/<li class="cat"><a [^>]*>([\s\S]*?)<\/a>/, card);
    const areasJa = [...card.matchAll(/area_id=\d+">#([^<]+)<\/a>/g)].map((a) =>
      decodeEntities(a[1]).trim(),
    );

    const img = /<img src="([^"]+)"/.exec(card);
    const imageUrl = img ? new URL(decodeEntities(img[1]), JA_BASE).toString() : null;

    const listHash = hash(
      [titleJa, startDate, endDate, dateTextJa, categoryJa, areasJa.join(",")].join("|"),
    );
    items.push({
      eventId,
      titleJa,
      startDate,
      endDate,
      dateTextJa,
      categoryJa,
      areasJa,
      imageUrl,
      listHash,
    });
  }

  const totalMatch = /件／(\d+)件中/.exec(html);
  return { items, total: totalMatch ? Number(totalMatch[1]) : null };
}
