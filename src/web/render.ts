import { AREA_EN, CATEGORY_EN, areaEn, categoryEn } from "../config";
import type { EventRow } from "../db";
import type { Filters } from "../filters";
import { areasLabel, priceLabel } from "../notify/format";
import { detailUrl } from "../scrape/jaDetail";
import { formatRange } from "../util/date";
import { escapeHtml as e } from "../util/html";

// Only http(s) links reach an href.
function safeUrl(url: string | null): string | null {
  return url && /^https?:\/\//i.test(url) ? url : null;
}

const CSS = `
:root { color-scheme: light dark; --muted: #777; --line: #8884; --accent: #b4002d; }
* { box-sizing: border-box; }
body { font: 16px/1.5 system-ui, "Hiragino Sans", "Noto Sans JP", sans-serif;
  margin: 0 auto; max-width: 980px; padding: 16px; }
h1 { font-size: 1.5rem; margin: 0 0 4px; }
h2 { font-size: 1.15rem; margin: 28px 0 8px; border-bottom: 2px solid var(--accent); }
a { color: var(--accent); }
.muted { color: var(--muted); font-size: .9rem; }
form { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 12px 0; }
select, button { font: inherit; padding: 4px 8px; }
.card { border: 1px solid var(--line); border-radius: 8px; padding: 12px; margin: 10px 0;
  display: flex; gap: 12px; align-items: flex-start; }
.card .text { flex: 1; min-width: 0; }
.thumb { flex: none; width: 128px; height: 96px; border-radius: 6px; object-fit: cover;
  background: var(--line); }
@media (max-width: 520px) { .thumb { width: 88px; height: 66px; } }
figure.hero { margin: 12px 0; }
figure.hero img { width: 100%; max-height: 420px; object-fit: cover; border-radius: 8px; }
figure.hero figcaption { font-size: .8rem; color: var(--muted); }
.card h3 { margin: 0; font-size: 1.05rem; }
.ja { color: var(--muted); font-size: .9rem; }
.meta { margin: 6px 0; font-size: .92rem; }
.tag { display: inline-block; border: 1px solid var(--line); border-radius: 99px;
  padding: 0 8px; font-size: .8rem; margin-right: 4px; }
.mt { font-size: .75rem; color: var(--muted); }
table { border-collapse: collapse; width: 100%; }
th, td { border-top: 1px solid var(--line); padding: 8px; vertical-align: top; text-align: left; }
th { width: 18%; white-space: nowrap; }
nav { display: flex; justify-content: space-between; align-items: center; gap: 12px;
  padding-bottom: 8px; margin-bottom: 12px; border-bottom: 1px solid var(--line); }
nav span { display: flex; gap: 12px; align-items: center; }
form.inline { display: inline; margin: 0; }
button.link { border: 0; background: none; color: var(--accent); padding: 0;
  text-decoration: underline; cursor: pointer; }
form.stack { flex-direction: column; align-items: stretch; max-width: 360px; }
form.stack input[type=text], form.stack input[type=password] { font: inherit; padding: 6px; }
.error { color: #c00; } .ok { color: #070; }
fieldset { border: 1px solid var(--line); border-radius: 8px; }
fieldset label { display: inline-block; min-width: 260px; }
td { width: 41%; white-space: pre-line; }
`;

export interface Viewer {
  username: string;
}

function nav(viewer: Viewer | null): string {
  const right = viewer
    ? `<a href="/account">${e(viewer.username)}</a>
<form method="post" action="/logout" class="inline"><button class="link">Log out</button></form>`
    : '<a href="/login">Log in</a> <a href="/register">Register</a>';
  return `<nav><a href="/"><b>Kyoto events</b></a><span>${right}</span></nav>`;
}

export function page(title: string, body: string, viewer: Viewer | null = null): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${e(title)}</title>
<style>${CSS}</style>
</head>
<body>
${nav(viewer)}
${body}
<p class="muted">Data: <a href="https://ja.kyoto.travel/event/">ja.kyoto.travel</a> and
<a href="https://kyoto.travel/en/events/">kyoto.travel</a> (© City of Kyoto and Kyoto City
Tourism Association). (MT) = machine translation. Check the official site before you go.</p>
</body>
</html>`;
}

// Linked from ja.kyoto.travel, not copied. no-referrer keeps this site's URLs
// out of the source site's logs.
function image(r: EventRow, cls: string): string {
  const src = safeUrl(r.image_url);
  if (!src) return "";
  return `<img class="${cls}" src="${e(src)}" alt="" loading="lazy" decoding="async"
referrerpolicy="no-referrer">`;
}

function hero(r: EventRow): string {
  if (!safeUrl(r.image_url)) return "";
  return `<figure class="hero">${image(r, "")}
<figcaption>Photo: <a href="${e(detailUrl(r.event_id))}" rel="noopener">ja.kyoto.travel</a>
</figcaption></figure>`;
}

function card(r: EventRow): string {
  const mt = r.title_en_source === "mt" ? ' <span class="mt">(MT)</span>' : "";
  const titleEn = r.title_en ? `${e(r.title_en)}${mt}` : e(r.title_ja);
  const venue = r.venue_en ?? r.venue_ja;
  const price = priceLabel(r);
  const category = categoryEn(r.category_ja) ?? r.category_ja;
  const area = areasLabel(r.areas_ja);
  const thumb = safeUrl(r.image_url)
    ? `<a href="/event/${r.event_id}" tabindex="-1" aria-hidden="true">${image(r, "thumb")}</a>`
    : "";
  return `<div class="card">
${thumb}
<div class="text">
<h3><a href="/event/${r.event_id}">${titleEn}</a></h3>
${r.title_en ? `<div class="ja" lang="ja">${e(r.title_ja)}</div>` : ""}
<div class="meta">📅 ${e(formatRange(r.start_date, r.end_date))}
${venue ? ` · 📍 ${e(venue)}` : ""}${price ? ` · 💴 ${e(price)}` : ""}</div>
<div>${category ? `<span class="tag">${e(category)}</span>` : ""}${
    area ? `<span class="tag">${e(area)}</span>` : ""
  }</div>
${r.summary_en ? `<p>${e(r.summary_en)}</p>` : ""}
</div>
</div>`;
}

function options(map: Record<string, string>, selected: string | null): string {
  return Object.entries(map)
    .map(([ja, en]) => {
      const sel = ja === selected ? " selected" : "";
      return `<option value="${e(ja)}"${sel}>${e(en)} / ${e(ja)}</option>`;
    })
    .join("");
}

export function renderHome(
  now: EventRow[],
  soon: EventRow[],
  f: Filters,
  today: string,
  soonDays: number,
  lastSync: string | null,
  viewer: Viewer | null = null,
): string {
  const form = `<form method="get" action="/">
<select name="area"><option value="">All areas</option>${options(AREA_EN, f.area)}</select>
<select name="category"><option value="">All categories</option>${options(
    CATEGORY_EN,
    f.category,
  )}</select>
<label><input type="checkbox" name="free" value="1"${f.freeOnly ? " checked" : ""}> Free only</label>
<button>Filter</button>
</form>`;
  const list = (rows: EventRow[]) =>
    rows.length ? rows.map(card).join("\n") : '<p class="muted">No events.</p>';
  const body = `<h1>Kyoto events</h1>
<p class="muted">Kyoto is the only city for now.</p>
<p class="muted">Today (JST): ${e(today)}. Last sync: ${e(lastSync ?? "never")}.</p>
${form}
<h2>Starting in the next ${soonDays} days (${soon.length})</h2>
${list(soon)}
<h2>On now (${now.length})</h2>
${list(now)}`;
  return page("Kyoto events", body, viewer);
}

function row(label: string, en: string | null, ja: string | null): string {
  if (!en && !ja) return "";
  return `<tr><th>${e(label)}</th><td>${e(en ?? "—")}</td><td lang="ja">${e(ja ?? "—")}</td></tr>`;
}

function link(label: string, url: string | null): string {
  const safe = safeUrl(url);
  return safe ? `<a href="${e(safe)}" rel="noopener" target="_blank">${e(label)}</a>` : "";
}

export function renderEvent(r: EventRow, viewer: Viewer | null = null): string {
  const mt = r.title_en_source === "mt" ? " (MT)" : "";
  const areas = (r.areas_ja ?? "").split(",").filter(Boolean);
  const areasEn = areas.map((a) => areaEn(a) ?? a).join(", ");
  const links = [
    link("Japanese source page", detailUrl(r.event_id)),
    link("English source page", r.source_url_en),
    link("Official site", r.official_url),
  ]
    .filter(Boolean)
    .join(" · ");
  const body = `<p><a href="/">← All events</a></p>
<h1>${e(r.title_en ?? r.title_ja)}${e(mt)}</h1>
<div class="ja" lang="ja">${e(r.title_ja)}</div>
${hero(r)}
${r.summary_en ? `<p>${e(r.summary_en)} <span class="mt">(MT summary)</span></p>` : ""}
<table>
<tr><th></th><th>English</th><th>日本語</th></tr>
<tr><th>Dates</th><td>${e(formatRange(r.start_date, r.end_date))}</td>
<td lang="ja">${e(r.date_text_ja ?? "—")}</td></tr>
${row("Hours", r.hours_en, r.hours_ja)}
${row("Closed", r.closed_en, r.closed_ja)}
${row("Venue", r.venue_en, r.venue_ja)}
${row("Access", r.access_en, r.access_ja)}
${row("Price", r.is_free === 1 ? "Free" : r.price_en, r.price_ja)}
${row("Area", areasEn || null, areas.join(", ") || null)}
${row("Category", categoryEn(r.category_ja), r.category_ja)}
${row("Phone", r.phone, r.phone)}
</table>
<p>${links}</p>`;
  return page(r.title_en ?? r.title_ja, body, viewer);
}
