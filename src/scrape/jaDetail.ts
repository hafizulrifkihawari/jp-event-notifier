import { JA_BASE } from "../config";
import { decodeEntities, htmlToText } from "../util/html";

export interface Detail {
  titleJa: string | null;
  dateTextJa: string | null;
  hoursJa: string | null;
  venueJa: string | null;
  accessJa: string | null;
  closedJa: string | null;
  officialUrl: string | null;
  priceJa: string | null;
  phone: string | null;
  descriptionJa: string | null;
}

export function detailUrl(eventId: number): string {
  return `${JA_BASE}/event/single.php?event_id=${eventId}`;
}

function section(html: string, heading: string): string | null {
  const start = html.indexOf(`<h2 class="mod_tit03">${heading}</h2>`);
  if (start < 0) return null;
  const end = html.indexOf("</section>", start);
  return html.slice(start, end < 0 ? undefined : end);
}

function tableRows(fragment: string): Map<string, string> {
  const rows = new Map<string, string>();
  const re = /<th>([\s\S]*?)<\/th>\s*<td>([\s\S]*?)<\/td>/g;
  for (const m of fragment.matchAll(re)) {
    rows.set(htmlToText(m[1]), m[2]);
  }
  return rows;
}

function textOrNull(fragment: string | undefined | null): string | null {
  if (fragment == null) return null;
  const t = htmlToText(fragment);
  return t === "" || t === "-" ? null : t;
}

export function parseDetail(html: string): Detail {
  const title = /<h1 class="lead">([\s\S]*?)<\/h1>/.exec(html);
  const sub = /<h1 class="lead">[\s\S]*?<\/h1>\s*<p class="sub">([\s\S]*?)<\/p>/.exec(html);

  const basic = section(html, "基本情報") ?? "";
  const rows = tableRows(basic);
  const homepage = rows.get("ホームページ");
  const hrefMatch = homepage ? /href="([^"]+)"/.exec(homepage) : null;
  const closedMatch = /<div class="mod_txt02">\s*<p>([\s\S]*?)<\/p>/.exec(basic);

  const price = section(html, "料金");
  const priceMain = price ? /<p class="mod_txt01">([\s\S]*?)<\/p>/.exec(price) : null;

  const contact = section(html, "お問い合わせ");
  const contactRows = contact ? tableRows(contact) : new Map<string, string>();

  const body = /<div class="newsBody__content">([\s\S]*?)<!-- \/newsBody__content -->/.exec(html);
  const description = textOrNull(body?.[1]);

  return {
    titleJa: textOrNull(title?.[1]),
    dateTextJa: textOrNull(rows.get("開催日程") ?? sub?.[1]),
    hoursJa: textOrNull(rows.get("時間")),
    venueJa: textOrNull(rows.get("場所")),
    accessJa: textOrNull(rows.get("アクセス")),
    closedJa: textOrNull(closedMatch?.[1]),
    officialUrl: hrefMatch ? decodeEntities(hrefMatch[1]) : null,
    priceJa: textOrNull(priceMain?.[1]),
    phone: textOrNull(contactRows.get("TEL")),
    // The source encodes some entities twice ("&amp;trade;").
    descriptionJa: description && decodeEntities(description),
  };
}

// Free means the price text says 無料 and lists no yen amount.
export function isFree(priceJa: string | null): boolean | null {
  if (!priceJa) return null;
  if (/[0-9０-９,，]+\s*円/.test(priceJa)) return false;
  return /無料/.test(priceJa) ? true : null;
}
