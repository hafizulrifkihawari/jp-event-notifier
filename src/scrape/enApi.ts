import { EN_API, USER_AGENT } from "../config";
import { decodeEntities } from "../util/html";

export interface EnTitle {
  eventId: number;
  titleEn: string;
  url: string;
}

interface WpEvent {
  slug: string;
  link: string;
  title: { rendered: string };
}

export function parseEnApi(items: WpEvent[]): EnTitle[] {
  const out: EnTitle[] = [];
  for (const item of items) {
    const eventId = Number(item.slug);
    if (!Number.isInteger(eventId) || eventId <= 0) continue;
    const titleEn = decodeEntities(item.title.rendered.replace(/<[^>]+>/g, "")).trim();
    if (titleEn) out.push({ eventId, titleEn, url: item.link });
  }
  return out;
}

// The English site uses the Japanese event_id as the post slug.
export async function fetchEnTitles(maxPages = 3): Promise<EnTitle[]> {
  const out: EnTitle[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const url = `${EN_API}?per_page=100&page=${page}&_fields=slug,link,title`;
    const res = await fetch(url, { headers: { "user-agent": USER_AGENT } });
    if (!res.ok) break;
    out.push(...parseEnApi(await res.json<WpEvent[]>()));
    const totalPages = Number(res.headers.get("x-wp-totalpages") ?? "1");
    if (page >= totalPages) break;
  }
  return out;
}
