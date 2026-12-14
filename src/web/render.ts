import { AREA_EN, CATEGORY_EN, areaEn, categoryEn } from "../config";
import type { EventRow } from "../db";
import { areasLabel, priceLabel } from "../notify/format";
import { detailUrl } from "../scrape/jaDetail";
import { formatRange, todayJst } from "../util/date";
import { escapeHtml as e } from "../util/html";

const PAPER_NAME = "Kyoto Gazette";

// Only http(s) links reach an href.
function safeUrl(url: string | null): string | null {
  return url && /^https?:\/\//i.test(url) ? url : null;
}

const NOISE =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E" +
  "%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' " +
  "stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .25 0 0 0 0 .2 0 0 0 0 .12 0 0 0 .16 0'/%3E" +
  "%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

const CSS = `
@font-face { font-family: "Old Standard TT"; font-weight: 400; font-style: normal;
  font-display: swap; src: url(/fonts/old-standard.woff2) format("woff2"); }
@font-face { font-family: "Old Standard TT"; font-weight: 400; font-style: italic;
  font-display: swap; src: url(/fonts/old-standard-italic.woff2) format("woff2"); }
@font-face { font-family: "Old Standard TT"; font-weight: 700; font-style: normal;
  font-display: swap; src: url(/fonts/old-standard-bold.woff2) format("woff2"); }
@font-face { font-family: "Playfair Display"; font-weight: 400 900; font-style: normal;
  font-display: swap; src: url(/fonts/playfair-display.woff2) format("woff2"); }
@font-face { font-family: "Abril Fatface"; font-weight: 400; font-style: normal;
  font-display: swap; src: url(/fonts/abril-fatface.woff2) format("woff2"); }
@font-face { font-family: "Alfa Slab One"; font-weight: 400; font-style: normal;
  font-display: swap; src: url(/fonts/alfa-slab-one.woff2) format("woff2"); }
:root {
  color-scheme: light;
  --paper: #ecd9b2; --paper-2: #dcc18f; --ink: #2a1c0e; --ink-soft: #4b3824;
  --muted: #6e5a40; --rule: #2f2112; --hair: #2f211259; --accent: #7a1d12;
  --jp: "Hiragino Mincho ProN", "Yu Mincho", "Noto Serif JP", serif;
  --serif: "Old Standard TT", Georgia, var(--jp);
  --display: "Playfair Display", Georgia, var(--jp);
  --fat: "Abril Fatface", "Playfair Display", Georgia, var(--jp);
  --slab: "Alfa Slab One", Rockwell, Georgia, var(--jp);
  --noise: ${NOISE};
  --paper-tex: var(--noise), var(--paper-smooth);
  /* The paper without its grain. A moving page uses it: squeezed grain shows as lines. */
  --paper-smooth:
    radial-gradient(ellipse 30% 22% at 16% 24%, #9a6a2e1f, transparent 70%),
    radial-gradient(ellipse 26% 30% at 84% 68%, #8a5a2a1a, transparent 70%),
    radial-gradient(ellipse 14% 10% at 62% 12%, #6b4a2016, transparent 70%),
    radial-gradient(circle at 28% 86%, #9a6a3016, transparent 12%),
    radial-gradient(ellipse at 50% 45%, #f2e2c0 0%, #e8d3a8 55%, #d6b884 100%);
  --aged: inset 0 0 90px #7a4f1f55, inset 0 0 14px #5a3a1a40;
}
* { box-sizing: border-box; }
html { background: #2b1e14; }
body { font: 17px/1.5 var(--serif); color: var(--ink); margin: 0 auto; max-width: 1320px;
  padding: 18px clamp(12px, 3vw, 36px) 32px; background: var(--paper-tex);
  box-shadow: var(--aged), 0 10px 40px #0006; min-height: 100vh; }
body.reading { overflow: hidden; }
a { color: var(--accent); }
img { -webkit-user-drag: none; }
h1, h2, h3 { font-family: var(--display); line-height: 1.05; }
.muted { color: var(--muted); font-size: .9rem; }

/* Top strip */
nav { display: flex; justify-content: space-between; align-items: center; gap: 12px;
  font: 700 .7rem/1 var(--serif); letter-spacing: .16em; text-transform: uppercase;
  border-bottom: 1px solid var(--rule); padding-bottom: 8px; }
nav a { color: var(--ink); text-decoration: none; }
nav a:hover { text-decoration: underline; }
nav span { display: flex; gap: 14px; align-items: center; white-space: nowrap; }
form.inline { display: inline; margin: 0; }
button.link { border: 0; background: none; color: inherit; padding: 0; cursor: pointer;
  font: inherit; letter-spacing: inherit; text-transform: inherit; }
button.link:hover { text-decoration: underline; background: none; }

/* Masthead */
.masthead { text-align: center; }
.mh-tags { display: flex; justify-content: space-between; align-items: center; gap: 12px;
  font: 700 .62rem/1.2 var(--serif); letter-spacing: .16em; text-transform: uppercase;
  border-bottom: 1px solid var(--rule); padding-bottom: 3px; }
.mh-tags .orn { font-size: 1rem; line-height: 1; }
.mh-title { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center;
  gap: clamp(8px, 1.5vw, 22px); margin: 4px 0; }
.mh-word { font: 400 clamp(1.5rem, 5.2vw, 4.4rem)/1 var(--slab); text-transform: uppercase;
  letter-spacing: .01em; text-shadow: 0 0 1px #2a1c0e66; }
.mh-word:first-child { text-align: right; }
.mh-word:last-child { text-align: left; }
.emblem { display: block; width: clamp(54px, 7vw, 104px); height: auto; color: var(--ink); }
.dateline { display: flex; border-top: 3px double var(--rule); border-bottom: 3px double var(--rule);
  font: 700 .6rem/1.2 var(--serif); letter-spacing: .12em; text-transform: uppercase; }
.dateline span { flex: 1 1 auto; padding: 4px 8px; border-left: 1px solid var(--rule);
  text-align: center; white-space: nowrap; }
.dateline span:first-child { border-left: 0; }
@media (max-width: 860px) { .dateline .opt { display: none; } }
@media (max-width: 560px) { .dateline .opt2 { display: none; }
  .sec-ribbon { font-size: .58rem; letter-spacing: .14em; } }
@media (max-width: 560px) {
  .mh-tags span:not(.orn) { display: none; }
  .mh-tags { justify-content: center; }
  .mh-title { grid-template-columns: 1fr; gap: 0; }
  .emblem { display: none; }
  .mh-word, .mh-word:first-child, .mh-word:last-child { text-align: center; font-size: 1.75rem; }
}
.sec-ribbon { text-align: center; font: 700 .66rem/1.3 var(--serif); letter-spacing: .22em;
  text-transform: uppercase; padding: 4px 0; border-bottom: 1px solid var(--rule); }

/* Forms */
form { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 12px 0; }
select, button, input { font: inherit; color: var(--ink); }
select { background: transparent; border: 1px solid var(--rule); padding: 4px 6px;
  max-width: 100%; min-width: 0; }
button { background: var(--ink); color: var(--paper); border: 0; padding: 6px 14px;
  text-transform: uppercase; letter-spacing: .12em; font-size: .75rem; cursor: pointer; }
button:hover { background: var(--accent); }

/* Sections */
.section-head { display: grid; grid-template-columns: 1fr auto; align-items: center;
  gap: 14px; margin: 0 0 14px; font-size: clamp(1.4rem, 3vw, 2rem); text-transform: uppercase;
  letter-spacing: .04em; }
.section-head .count { font: italic 400 .9rem var(--serif); text-transform: none;
  color: var(--muted); letter-spacing: 0; }
.section-head .title { border-bottom: 2px solid var(--rule); padding-bottom: 4px; }
.empty { font-style: italic; color: var(--muted); text-align: center; padding: 20px; }

/* One event = one story box. The whole box is the link. */
.rubric { container-type: size; display: block; position: relative; overflow: hidden;
  flex: 1 1 0; min-height: 0; color: inherit; text-decoration: none; text-align: center;
  padding: 10px 4px; -webkit-user-drag: none;
  transition: background .25s, filter .35s, opacity .35s; }
.rubric:hover { background: #fff4d838; }
.rubric:focus-visible { outline: 2px dashed var(--ink); outline-offset: -4px; }
.rubric.dim { filter: blur(2.5px) grayscale(1); opacity: .3; pointer-events: none; }
.r-in { display: flex; flex-direction: column; gap: 5px; height: 100%; }
.plate { position: relative; flex: none; height: 30cqh; margin: 0; border: 1px solid var(--ink);
  padding: 2px; }
/* A faint print grain over the photo. The photo keeps its colour. */
.plate::after { content: ""; position: absolute; inset: 2px; pointer-events: none;
  background-image: radial-gradient(#2a1c0e40 .5px, transparent 1px); background-size: 3px 3px;
  opacity: .25; }
.thumb { display: block; width: 100%; height: 100%; object-fit: cover;
  filter: sepia(.18) saturate(.92) contrast(1.03); transition: filter .4s; }
.rubric:hover .thumb, .rubric:focus-visible .thumb { filter: none; }
.r-text { flex: 1; min-height: 0; overflow: hidden;
  -webkit-mask-image: linear-gradient(#000 calc(100% - 20px), transparent);
  mask-image: linear-gradient(#000 calc(100% - 20px), transparent); }
.kicker { font: 700 .52rem/1.3 var(--serif); letter-spacing: .16em; text-transform: uppercase;
  color: var(--ink-soft); margin-bottom: 2px; white-space: nowrap; overflow: hidden;
  text-overflow: ellipsis; }
.headline { font: 800 clamp(.78rem, 4.2cqw, .98rem)/1.12 var(--display); text-transform: uppercase;
  margin: 0 0 3px; letter-spacing: .005em; }
.deck { color: var(--ink-soft); font-size: .72rem; margin: 0 0 3px; font-style: italic; }
.rubric .deck { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.byline { font: 700 .55rem/1.3 var(--serif); text-transform: uppercase; letter-spacing: .08em;
  color: var(--ink); border-top: 1px solid var(--rule); border-bottom: 1px solid var(--rule);
  padding: 2px 0; margin: 3px 0 4px; white-space: nowrap; overflow: hidden;
  text-overflow: ellipsis; }
.byline b { font-weight: 700; }
.kicker .tag { display: inline-block; font: 700 .5rem/1 var(--serif); letter-spacing: .12em;
  padding: 2px 4px 1px; margin-right: 5px; border: 1px solid currentColor;
  vertical-align: 1px; }
.kicker .tag.on { background: var(--accent); border-color: var(--accent); color: var(--paper); }
.kicker .tag.soon { color: var(--accent); }
.lede { margin: 0; text-align: justify; hyphens: auto; }
.rubric .lede { font-size: .76rem; line-height: 1.38; }
.rubric .lede:not(.auto)::first-letter { font: 400 2.4em/.8 var(--fat); float: left;
  margin: 2px 3px 0 0; }
.rubric .lede.auto { font-style: italic; text-align: center; }
.headline { display: -webkit-box; -webkit-line-clamp: 3; -webkit-box-orient: vertical;
  overflow: hidden; }
.rubric.lead .headline { font: 400 clamp(1.05rem, 3.6cqw, 1.6rem)/1.06 var(--fat); }
.rubric.lead .deck { white-space: normal; display: inline-block; max-width: 100%;
  border: 1px solid var(--rule); padding: 2px 10px; font: 700 italic .78rem var(--serif); }
.rubric.lead .plate { height: 40cqh; }
.rubric.lead .lede { font-size: .82rem; }
.gone { display: none; }
.mt { font-size: .66rem; color: var(--muted); font-style: normal; letter-spacing: .04em;
  font-family: var(--serif); }
@container (min-width: 440px) { .rubric .lede.long { columns: 2; column-gap: 16px;
  column-rule: 1px solid var(--hair); } }
/* Picture left, text right, when the box is wide enough for both */
@container (min-aspect-ratio: 6 / 5) and (min-width: 280px) and (min-height: 100px) {
  .r-in { flex-direction: row; gap: 10px; }
  .rubric .r-in > figure.plate { height: auto; width: 38cqw; }
  .rubric.lead .r-in > figure.plate { width: 46cqw; }
  .rubric:not(.lead) .lede.long { columns: 1; }
}
@container (max-height: 200px) and (max-aspect-ratio: 8 / 5) { .plate { display: none; } }

/* Space that no event fills: an old-style advertisement */
.filler { flex: 1 1 0; min-height: 0; display: flex; align-items: center; justify-content: center;
  text-align: center; padding: 10px 4px; overflow: hidden; }
.ad { border: 4px double var(--rule); padding: 10px 14px; max-width: 100%; max-height: 100%;
  overflow: hidden; }
.ad::before { content: "❦"; display: block; font-size: 1.2rem; line-height: 1; }
.ad-head { font: 400 clamp(1.1rem, 2vw, 1.6rem)/1.05 var(--fat); text-transform: uppercase;
  margin-top: 4px; }
.ad-body { font-style: italic; font-size: .8rem; color: var(--ink-soft); margin: 6px 0 0; }
.ad a { display: inline-block; margin-top: 6px; font: 700 .7rem var(--serif);
  letter-spacing: .12em; text-transform: uppercase; color: var(--ink); }
.empty.whole { flex: 1; display: flex; align-items: center; justify-content: center; margin: 0; }

/* Without JS: one grid per section */
.pool { margin-top: 24px; }
.pool-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  grid-auto-rows: 360px; border-top: 1px solid var(--rule); }
.paper { display: none; }
.js .pool, .js main > .masthead { display: none; }

/* With JS: a paper on a desk, with pages that turn */
html.js body.home { height: 100vh; height: 100dvh; min-height: 0; max-width: none; overflow: hidden;
  display: flex; flex-direction: column; padding: 8px clamp(6px, 2vw, 28px) 0;
  background: radial-gradient(ellipse at 50% 30%, #4d3624, #22160d 75%),
    repeating-linear-gradient(92deg, #ffffff05 0 2px, transparent 2px 9px);
  box-shadow: none; color: var(--ink); }
html.js body.home > main { flex: 1; min-height: 0; display: flex; flex-direction: column;
  width: 100%; max-width: 1500px; margin: 0 auto; }
html.js body.home > main > footer { display: none; }
html.js body.home nav { border-bottom: 0; color: #ead9b5; padding: 2px 4px 8px; }
html.js body.home nav a { color: #ead9b5; }
.js .paper { display: flex; flex-direction: column; flex: 1; min-height: 0; }
.stack { position: relative; flex: 1; min-height: 0; perspective: 2200px;
  touch-action: pan-y pinch-zoom; }
.page-leaf { position: absolute; inset: 0; transform-style: preserve-3d;
  transform-origin: left center; visibility: hidden; }
.page-leaf.current { visibility: visible; z-index: 2; }
.page-leaf.under { visibility: visible; z-index: 1; }
.page-leaf.turning { visibility: visible; z-index: 3; }
.page-leaf > .sheet { position: absolute; inset: 0; backface-visibility: hidden; }
.pl-back { position: absolute; inset: 0; transform: rotateY(180deg); backface-visibility: hidden;
  background: var(--paper-tex); box-shadow: var(--aged), 0 10px 30px #0008; overflow: hidden; }
.pl-back::before { content: ""; position: absolute; inset: 7% 5%; opacity: .5;
  background: repeating-linear-gradient(0deg, #2a1c0e16 0 1px, transparent 1px 7px),
    repeating-linear-gradient(90deg, transparent 0 23%, #f0dfbb 23% 25%); }
.sheet { display: flex; flex-direction: column; overflow: hidden;
  padding: clamp(8px, 1.4vw, 20px) clamp(10px, 1.8vw, 26px) 6px;
  background: var(--paper-tex); box-shadow: var(--aged), 0 10px 30px #0008; }
/* Slightly darker paper at the side edges */
.sheet::after { content: ""; position: absolute; inset: 0; pointer-events: none; z-index: 4;
  mix-blend-mode: multiply;
  background: linear-gradient(90deg, #5a3a1a12, transparent 12%, transparent 88%, #5a3a1a14); }
.turn-shade { position: absolute; inset: 0; z-index: 5; pointer-events: none;
  background: linear-gradient(90deg, #1a0f0599, #1a0f0533 45%, transparent 80%); }
/* The page turn: a moving fold line. The folded part is one smooth sheet. */
.fold-wrap { position: absolute; inset: 0; z-index: 4; pointer-events: none; overflow: hidden;
  filter: drop-shadow(-5px 2px 8px rgba(20, 12, 4, .35)); }
.fold-flap { position: absolute; inset: 0; overflow: hidden; }
.fold-cast { position: absolute; inset: 0; z-index: 2; pointer-events: none; overflow: hidden; }
.fold-in { position: absolute; }
.fold-l { transform-origin: right center; }
.fold-r { transform-origin: left center; }
.sheet-head { display: flex; justify-content: space-between; gap: 10px; align-items: baseline;
  font: 700 .62rem/1.3 var(--serif); letter-spacing: .14em; text-transform: uppercase;
  border-bottom: 3px double var(--rule); padding-bottom: 4px; }
.cols { flex: 1; min-height: 0; display: flex; margin-top: 6px; }
.box { min-width: 0; min-height: 0; display: flex; }
.box.row { flex-direction: row; }
.box.col { flex-direction: column; }
.box.row > * + * { border-left: 1px solid var(--rule); }
.box.top.row > * + * { border-left: 3px double var(--rule); }
.box.col > * + * { border-top: 1px solid var(--rule); }
.box.top.col > * + * { border-top: 3px double var(--rule); }
.cols > .box { flex: 1 1 0 !important; }
.box > .rubric, .box > .filler { padding: 10px 12px; }

/* Slot roles: each gives a story a different look */
.rubric.tall .plate { height: 46cqh; }
.rubric.tall .headline { font: 400 clamp(.82rem, 4.4cqw, 1.02rem)/1.1 var(--slab);
  letter-spacing: .01em; }
.rubric.brief { text-align: left; }
.rubric.brief .plate { display: none; }
.rubric.brief .r-in { border: 1px solid var(--rule); outline: 1px solid var(--rule);
  outline-offset: -5px; padding: 10px 12px; }
.rubric.brief .headline { font: italic 700 clamp(.85rem, 4.6cqw, 1.05rem)/1.12 var(--display);
  text-transform: none; }
.rubric.brief .kicker { color: var(--accent); }
.rubric.brief .lede.auto { text-align: left; }
.sheet-foot { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; gap: 12px;
  font-size: .62rem; line-height: 1.3; color: var(--ink-soft); border-top: 3px double var(--rule);
  padding: 4px 0 2px; }
.sheet-foot .orn { font-size: 1rem; }
.sheet-foot .folio-no { text-align: right; white-space: nowrap; text-transform: uppercase;
  letter-spacing: .14em; font-weight: 700; }
.sheet-foot a { color: var(--ink); }
.pager { position: relative; display: flex; align-items: center; justify-content: space-between;
  gap: 10px; padding: 8px 0 10px; font-size: .8rem; color: #ead9b5; }
.pager .where { flex: 1; text-transform: uppercase; letter-spacing: .12em; text-align: center; }
.pager .turn { background: var(--paper); color: var(--ink); font-weight: 700; }
.pager .turn:hover { background: #fff1cf; }
.pager .turn:disabled { opacity: .3; cursor: default; background: var(--paper); }
.pager .turns { display: flex; gap: 6px; }
@media (max-width: 560px) { .pager .turn.first .lbl { display: none; } }
.pager .ghost { background: transparent; color: #ead9b5; border: 1px solid #ead9b580;
  padding: 4px 10px; }
.pager .ghost:hover { background: var(--paper); color: var(--ink); }
.filter-toggle.on { background: var(--accent); color: var(--paper); border-color: var(--accent); }
@media (max-width: 640px) {
  .pager .where { font-size: .68rem; letter-spacing: .08em; }
  .sheet-foot { grid-template-columns: 1fr auto; }
  .sheet-foot .orn { display: none; }
  .sheet-foot .credit { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
    overflow: hidden; }
}

/* Filter panel: slides up from the pager */
.filter-panel { position: absolute; left: 0; right: 0; bottom: calc(100% + 6px); z-index: 10;
  color: var(--ink); background: var(--paper-tex); box-shadow: var(--aged), 0 -12px 30px #0006;
  border: 2px solid var(--rule); padding: 12px 16px 10px;
  transform: translateY(14px); opacity: 0; visibility: hidden;
  transition: transform .25s, opacity .25s, visibility 0s .25s; }
.filter-panel.open { transform: none; opacity: 1; visibility: visible;
  transition: transform .25s, opacity .25s; }
.filter-panel .ghost { color: var(--ink); border-color: var(--rule); }
.filter-panel .ghost:hover { background: var(--ink); color: var(--paper); }
.fp-head { display: flex; justify-content: space-between; align-items: baseline;
  border-bottom: 3px double var(--rule); padding-bottom: 4px; margin-bottom: 10px; }
.fp-head b { font: 400 1.2rem var(--fat); text-transform: uppercase; letter-spacing: .04em; }
.fp-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.fp-row input[type=search] { flex: 2 1 240px; padding: 6px 8px; background: #fff6e2a0;
  border: 1px solid var(--rule); }
.fp-row select { flex: 1 1 170px; padding: 6px; }
.fp-result { margin: 10px 0 0; font-size: .82rem; color: var(--ink-soft); }
.fp-result .pages { display: inline-flex; flex-wrap: wrap; gap: 4px; margin-left: 6px; }
.fp-result .pages button { padding: 2px 8px; font-size: .72rem; }

/* The opened paper */
.reader { position: fixed; inset: 0; z-index: 50; overflow-y: auto; overscroll-behavior: contain; }
.reader[hidden] { display: none; }
.reader-backdrop { position: fixed; inset: 0; background: radial-gradient(ellipse at center,
  #2a2118cc, #120d08ee); }
.reader-slot { position: relative; padding: 64px clamp(8px, 3vw, 40px) 48px; min-height: 100%; }
.reader-close { position: fixed; top: 14px; right: 16px; z-index: 3; background: var(--paper);
  color: var(--ink); border: 2px solid var(--ink); font-weight: 700; box-shadow: 3px 3px 0 #000a; }
.reader-close:hover { background: var(--accent); color: var(--paper); }
.spread { position: relative; margin: 0 auto; max-width: 1180px; perspective: 2600px; }
.leaf { position: relative; }
.page, .face { background: var(--paper-tex);
  padding: clamp(14px, 2.2vw, 26px); }
.leaf-r.page, .leaf-l .front { box-shadow: var(--aged), 0 18px 40px #0006; }
.folio { display: flex; justify-content: space-between; gap: 10px; font-size: .7rem;
  letter-spacing: .14em; text-transform: uppercase; border-bottom: 3px double var(--rule);
  padding-bottom: 5px; margin-bottom: 10px; }
.big-head { font: 400 clamp(1.35rem, 2.4vw, 1.95rem)/1.06 var(--fat); text-transform: uppercase;
  letter-spacing: .005em; margin: 0 0 5px; text-wrap: balance; }
.big-head.long { font-size: clamp(1.15rem, 1.9vw, 1.55rem); }
.spread .deck { font-size: .78rem; line-height: 1.35; }
figure.hero { margin: 10px 0; border: 1px solid var(--rule); padding: 3px; }
figure.hero img { display: block; width: 100%; max-height: 340px; object-fit: cover; }
figure.hero figcaption { font-size: .75rem; color: var(--muted); font-style: italic;
  padding-top: 4px; }
.spread .lede { font-size: .92rem; line-height: 1.45; margin: 0; }
.spread .lede::first-letter { font: 900 3em/.8 var(--display); float: left;
  margin: 4px 6px 0 0; color: var(--accent); }
.story { font-size: .88rem; line-height: 1.45; text-align: justify; hyphens: auto; }
.story p { margin: 0 0 .45em; text-indent: 1.2em; }
.story[hidden] { display: none; }
.story-head { display: flex; justify-content: space-between; align-items: center; gap: 8px; }
.tr-toggle { display: none; font: 700 .66rem/1 var(--serif); letter-spacing: .08em;
  text-transform: none; padding: 4px 8px; border: 1px solid var(--ink); background: transparent;
  color: var(--ink); cursor: pointer; white-space: nowrap; }
.js .tr-toggle { display: inline-block; }
.tr-toggle:hover, .tr-toggle[aria-pressed="true"] { background: var(--ink); color: var(--paper); }
.story p:first-child { text-indent: 0; }
.story[lang="ja"] { text-align: left; line-break: strict; }
.story[lang="ja"] p { text-indent: 1em; }
.story-note { font: italic .85rem var(--serif); color: var(--muted); margin: 0 0 8px; }
.box-head { font-size: .82rem; text-transform: uppercase; letter-spacing: .14em; margin: 14px 0 6px;
  border-bottom: 1px solid var(--rule); padding-bottom: 3px; }
.glance { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 0;
  border: 2px solid var(--rule); margin: 0; }
.glance div { padding: 6px 10px; border-right: 1px solid var(--hair); }
.glance div:last-child { border-right: 0; }
.glance dt { font-size: .66rem; letter-spacing: .18em; text-transform: uppercase; color: var(--muted); }
.glance dd { margin: 2px 0 0; font: 700 .92rem/1.25 var(--display); }
table { border-collapse: collapse; width: 100%; font-size: .8rem; line-height: 1.35; }
th, td { border-top: 1px solid var(--hair); padding: 4px 5px; vertical-align: top; text-align: left; }
thead th { font-size: .68rem; letter-spacing: .16em; text-transform: uppercase; border-top: 0; }
th { width: 18%; white-space: nowrap; font-weight: 700; }
td { width: 41%; white-space: pre-line; }
.see-also { list-style: none; padding: 0; margin: 0; }
.see-also li { padding: 4px 0; border-bottom: 1px dotted var(--hair); }
.see-also li::before { content: "☞ "; color: var(--accent); }
.fold { display: inline-block; margin-top: 22px; font: italic .95rem var(--serif); }
.back { display: none; }
@media (min-width: 860px) {
  .spread { display: grid; grid-template-columns: 1fr 1fr; }
  .leaf-l { z-index: 2; transform-style: preserve-3d; transform-origin: right center; }
  .spread.measure { align-items: start; }
  .spread.measure .leaf-l .front { height: auto; }
  .leaf-l .front { height: 100%; backface-visibility: hidden;
    box-shadow: inset -28px 0 32px -26px #0007, 0 18px 40px #0006; }
  .leaf-r.page { box-shadow: inset 28px 0 32px -26px #0007, 0 18px 40px #0006; }
  .back { display: flex; flex-direction: column; position: absolute; inset: 0;
    transform: rotateY(180deg); backface-visibility: hidden; text-align: center;
    border: 1px solid var(--rule); box-shadow: 0 18px 40px #0006; overflow: hidden; }
  .cover-mast { font: 900 clamp(1.6rem, 3vw, 2.6rem)/1 var(--display);
    border-bottom: 3px double var(--rule); padding-bottom: 10px; }
  .cover-extra { margin: 14px auto; background: var(--accent); color: var(--paper);
    font: 700 .8rem var(--serif); letter-spacing: .4em; padding: 4px 12px 4px 16px; }
  .cover-head { font: 900 clamp(1.3rem, 2.3vw, 2rem)/1.1 var(--display); margin-top: 4px;
    text-wrap: balance; display: -webkit-box; -webkit-box-orient: vertical;
    -webkit-line-clamp: 4; overflow: hidden; flex: none; }
  .cover-line { display: flex; justify-content: space-between; gap: 8px; flex: none;
    font: 700 .6rem/1.3 var(--serif); letter-spacing: .14em; text-transform: uppercase;
    border-bottom: 1px solid var(--rule); padding: 4px 0; }
  .cover-extra { flex: none; }
  .cover-deck { font: italic .82rem/1.35 var(--serif); color: var(--ink-soft); margin: 6px 0 0;
    flex: none; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
  .cover-photo { position: relative; flex: 1 1 0; min-height: 90px; max-height: 620px;
    margin: 12px 0 0;
    border: 1px solid var(--rule); padding: 3px; display: grid; place-items: center; }
  .cover-photo img { position: absolute; inset: 3px; width: calc(100% - 6px);
    height: calc(100% - 6px); object-fit: cover; filter: sepia(.18) saturate(.92); }
  .cover-photo.gone img { display: none; }
  .cover-photo .emblem { width: min(40%, 140px); opacity: .55; }
  .cover-stamp { position: absolute; top: 14px; right: -6px; z-index: 1;
    transform: rotate(8deg); font: 700 .78rem/1 var(--serif); letter-spacing: .18em;
    text-transform: uppercase; padding: 6px 10px 5px; border: 2px solid var(--accent);
    outline: 1px solid var(--accent); outline-offset: 2px; color: var(--accent);
    background: #ecd9b2e6; }
  .cover-stamp.on { background: var(--accent); color: var(--paper); outline-offset: -5px;
    outline-color: var(--paper); }
  .cover-facts { display: grid; grid-template-columns: repeat(4, 1fr); flex: none;
    margin: 12px 0 0; border-top: 3px double var(--rule); border-bottom: 3px double var(--rule); }
  .cover-facts div { padding: 5px 6px; border-right: 1px solid var(--hair); min-width: 0; }
  .cover-facts div:last-child { border-right: 0; }
  .cover-facts dt { font-size: .58rem; letter-spacing: .18em; text-transform: uppercase;
    color: var(--muted); }
  .cover-facts dd { margin: 2px 0 0; font: 700 .8rem/1.2 var(--display); overflow: hidden;
    display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; }
  .cover-teaser { flex: 0 1 auto; min-height: 4.2em; overflow: hidden; margin: 10px 0 0;
    text-align: justify; hyphens: auto; font-size: .8rem; line-height: 1.4; columns: 2;
    column-gap: 18px; column-rule: 1px solid var(--hair);
    -webkit-mask-image: linear-gradient(#000 calc(100% - 1.4em), transparent);
    mask-image: linear-gradient(#000 calc(100% - 1.4em), transparent); }
  .cover-teaser p { margin: 0; }
  .cover-teaser p::first-letter { font: 400 2.6em/.8 var(--fat); float: left;
    margin: 4px 5px 0 0; }
  .cover-more { flex: none; text-align: right; font: italic 700 .8rem var(--serif);
    color: var(--accent); margin-top: 6px; }
  .cover-orn { flex: none; margin-top: auto; padding-top: 8px; border-top: 1px solid var(--rule);
    font-size: .8rem; letter-spacing: .4em; color: var(--ink-soft); }
}
/* Squeezed paper grain shows as lines, so a turning leaf has smooth paper. */
.spread .back, .spread.turning .leaf-l .front { background: var(--paper-smooth); }
/* Shadows that follow a turning leaf. They are clear when the spread is open. */
.leaf-shade, .page-shade { position: absolute; inset: 0; pointer-events: none; opacity: 0;
  z-index: 5; }
.leaf-shade { background: linear-gradient(270deg, #1a0f0566, #1a0f0522 50%, transparent);
  backface-visibility: hidden; }
.page-shade { background: linear-gradient(90deg, #1a0f0599, #1a0f0522 45%, transparent 85%); }
.leaf-r { position: relative; }
@media (max-width: 859px) {
  .leaf-r { transform-origin: top center; }
  .leaf-l .front { padding-bottom: 8px; box-shadow: 0 18px 40px #0006; }
  .leaf-r.page { border-top: 1px dashed var(--hair); }
}

/* Event page opened from a link */
.standalone { padding: 20px 0; perspective: 2600px; }
.standalone .back-link { display: inline-block; margin-bottom: 14px; }
@media (min-width: 860px) and (prefers-reduced-motion: no-preference) {
  .standalone .leaf-l { animation: unfold 1s .25s cubic-bezier(.45, .05, .25, 1) both; }
  @keyframes unfold { from { transform: rotateY(180deg); } }
}
@media (max-width: 859px) and (prefers-reduced-motion: no-preference) {
  .standalone .leaf-r { animation: unrollY .8s .2s cubic-bezier(.2, .7, .2, 1) both; }
  @keyframes unrollY { from { transform: rotateX(-90deg); opacity: 0; } }
}

/* Auth and account pages */
main > h1 { font-size: 2.2rem; margin-top: 24px; }
form.stack { flex-direction: column; align-items: stretch; max-width: 380px; }
form.stack input[type=text], form.stack input[type=password] { padding: 7px;
  background: #fffdf6; border: 1px solid var(--rule); }
.error { color: #a10000; } .ok { color: #1d5e1d; }
fieldset { border: 1px solid var(--rule); background: #fffdf655; }
fieldset label { display: inline-block; min-width: 260px; }
footer { margin-top: 36px; border-top: 3px double var(--rule); padding-top: 8px;
  text-align: center; }
`;

// Lays the stories out in newspaper columns, page by page, to fit the screen.
// A page turns over its left edge like a newspaper page. Rebuilds on resize.
const PAPER_SCRIPT = `
(function () {
  var paper = document.getElementById("paper");
  if (!paper) return;
  var stack = paper.querySelector(".stack");
  var where = paper.querySelector(".where");
  var prev = paper.querySelector(".turn.prev");
  var first = paper.querySelector(".turn.first");
  var next = paper.querySelector(".turn.next");
  var panel = document.getElementById("filter-panel");
  var toggle = paper.querySelector(".filter-toggle");
  var fText = document.getElementById("fp-text");
  var fCat = document.getElementById("fp-cat");
  var fArea = document.getElementById("fp-area");
  var fFree = document.getElementById("fp-free");
  var fResult = panel.querySelector(".fp-result");
  var masthead = document.querySelector(".masthead");
  var footer = document.querySelector("main > footer");
  var fillTpl = document.getElementById("fillers");
  var ads = fillTpl ? [].slice.call(fillTpl.content.children) : [];
  var reduce = matchMedia("(prefers-reduced-motion: reduce)");
  var paperName = paper.dataset.name;
  var paperDate = paper.dataset.date;
  var pools = [].slice.call(document.querySelectorAll(".pool"));
  var sections = pools.map(function (p) {
    return {
      title: p.dataset.title,
      note: p.dataset.note,
      empty: p.querySelector(".empty"),
      items: [].slice.call(p.querySelectorAll(".rubric"))
    };
  });
  pools.forEach(function (p) { p.remove(); });
  var leaves = [];
  var cur = 0;
  var busy = false;
  var lastSize = "";
  var adNo = 0;

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  function head() {
    var h = el("div", "sheet-head");
    h.append(el("span", "sh-side", paperName), el("span", "sh-side", paperDate));
    return h;
  }

  function foot(n) {
    var f = el("div", "sheet-foot");
    var c = el("span", "credit");
    c.innerHTML = footer ? footer.innerHTML : "";
    f.append(c, el("span", "orn", "❧ ✦ ❧"), el("span", "folio-no", "Page " + n));
    return f;
  }

  // Page templates. R is a row and C a column of boxes; S is one story slot.
  // The number is the share of space. A slot role changes how its story looks:
  // "lead" big headline, "tall" big picture, "brief" boxed text without picture.
  function S(w, role) { return { w: w, role: role || "" }; }
  function R(w, kids) { return { w: w, dir: "row", kids: kids }; }
  function C(w, kids) { return { w: w, dir: "col", kids: kids }; }
  var FRONT = R(1, [C(1, [S(1), S(1, "brief")]), C(2.1, [S(2.3, "lead"), S(1)]),
    C(1, [S(1, "tall"), S(1)])]);
  var FRONT_SHORT = R(1, [C(1, [S(1)]), C(2, [S(1, "lead")]), C(1, [S(1), S(1, "brief")])]);
  var DESK = [
    C(1, [R(1.35, [S(2, "lead"), C(1, [S(1), S(1, "brief")])]), R(1, [S(1), S(1, "tall"), S(1)])]),
    R(1, [C(1.1, [S(1, "tall"), S(0.8, "brief"), S(1)]), C(1.9, [S(1.7, "lead"), R(1, [S(1), S(1)])]),
      C(1, [S(1.4, "tall"), S(1)])]),
    C(1, [S(1, "lead"), R(1.25, [S(1), S(1, "brief"), S(1, "tall"), S(1)])]),
    R(1, [C(2, [S(1.3, "lead"), R(1, [S(1), S(1, "brief")])]), C(1, [S(1, "tall"), S(1), S(0.8, "brief")])]),
    R(1, [C(1, [S(1), S(1, "brief"), S(1)]), C(1.2, [S(1, "tall"), S(1)]), C(1.6, [S(1.6, "lead"),
      S(1, "brief")])])
  ];
  var DESK_SHORT = [
    R(1, [C(2, [S(1, "lead")]), C(1, [S(1), S(1, "brief")]), C(1, [S(1, "tall")])]),
    C(1, [S(1.1, "lead"), R(1, [S(1), S(1, "brief"), S(1)])]),
    R(1, [C(1, [S(1, "tall")]), C(1, [S(1), S(1, "brief")]), C(1.8, [S(1, "lead")])])
  ];
  var TAB = [
    R(1, [C(1.5, [S(2, "lead"), S(1)]), C(1, [S(1), S(1, "brief"), S(1)])]),
    C(1, [S(1.3, "lead"), R(1, [S(1, "tall"), C(1, [S(1), S(1, "brief")])])]),
    R(1, [C(1, [S(1, "tall"), S(1)]), C(1.4, [S(1, "brief"), S(1.6, "lead")])])
  ];
  var TAB_SHORT = [
    R(1, [C(1.5, [S(1, "lead")]), C(1, [S(1), S(1, "brief")])]),
    C(1, [S(1, "lead"), R(1, [S(1), S(1, "tall")])])
  ];

  // Phones: one column. The place of the lead and of the brief changes by page.
  function phone(H, page) {
    var n = Math.max(2, Math.floor((H - 40) / 200));
    var kids = [];
    for (var j = 0; j < n; j++) kids.push(S(1));
    if (page % 3 === 0) { kids[0] = S(1.6, "lead"); kids[n - 1] = S(0.8, "brief"); }
    else if (page % 3 === 1) { kids[1] = S(0.8, "brief"); kids[n - 1] = S(1.4, "tall"); }
    else { kids[0] = S(0.8, "brief"); kids[n - 1] = S(1.6, "lead"); }
    return C(1, kids);
  }

  function template(W, H, page) {
    if (W >= 980) {
      if (page === 0) return H >= 600 ? FRONT : FRONT_SHORT;
      var set = H >= 600 ? DESK : DESK_SHORT;
      return set[(page - 1) % set.length];
    }
    if (W >= 620) {
      var tset = H >= 700 ? TAB : TAB_SHORT;
      return tset[page % tset.length];
    }
    return phone(H, page);
  }

  function slots(node, out) {
    if (node.kids) node.kids.forEach(function (k) { slots(k, out); });
    else out.push(node);
    return out;
  }

  function hasPicture(r) {
    var f = r.querySelector(".plate");
    return !!f && !f.classList.contains("gone");
  }

  // Lead and tall slots take a story with a picture, a brief slot takes one
  // without, when the page has one. Other slots keep the date order.
  function assign(list, chunk) {
    var left = chunk.slice();
    var map = new Map();
    function pick(test) {
      var k = left.findIndex(test);
      return k < 0 ? null : left.splice(k, 1)[0];
    }
    ["lead", "tall", "brief", ""].forEach(function (role) {
      list.forEach(function (sl) {
        if (sl.role !== role || !left.length) return;
        var want = role === "brief" ? function (r) { return !hasPicture(r); }
          : role ? hasPicture : function () { return true; };
        map.set(sl, pick(want) || left.shift());
      });
    });
    return map;
  }

  function lay(node, parent, map, depth) {
    var box;
    if (node.kids) {
      box = el("div", "box " + node.dir + (depth === 0 ? " top" : ""));
      node.kids.forEach(function (k) { lay(k, box, map, depth + 1); });
    } else {
      box = map.get(node);
      if (box) {
        box.classList.remove("lead", "tall", "brief");
        if (node.role) box.classList.add(node.role);
      } else if (ads.length) {
        box = ads[adNo++ % ads.length].cloneNode(true);
      } else {
        box = el("div", "filler");
      }
    }
    box.style.flex = node.w + " 1 0";
    parent.append(box);
  }

  function show(i) {
    leaves.forEach(function (l, k) {
      l.className = "page-leaf" + (k === i ? " current" : "");
    });
  }

  function build() {
    var old = leaves[cur];
    var keep = old && old.querySelector(".rubric");
    stack.replaceChildren();
    leaves = [];
    var W = stack.clientWidth;
    adNo = 0;
    sections.forEach(function (sec) {
      var i = 0;
      do {
        var leaf = el("div", "page-leaf");
        var sheet = el("section", "sheet");
        leaf.append(sheet, el("div", "pl-back"));
        sheet.setAttribute("aria-label", "Page " + (leaves.length + 1));
        if (!leaves.length) {
          if (masthead) sheet.append(masthead);
          sheet.append(el("div", "sec-ribbon",
            "❧ " + sec.title + " · " + sec.note + " ❧"));
        } else {
          sheet.append(head());
        }
        var cols = el("div", "cols");
        sheet.append(cols, foot(leaves.length + 1));
        stack.append(leaf);
        leaves.push(leaf);
        var tpl = template(W, cols.clientHeight, leaves.length - 1);
        var list = slots(tpl, []);
        var chunk = sec.items.slice(i, i + list.length);
        if (!chunk.length) {
          var none = sec.empty || el("p", "empty", "No notices in this edition.");
          none.classList.add("whole");
          cols.append(none);
        } else {
          lay(tpl, cols, assign(list, chunk), 0);
        }
        i += chunk.length;
      } while (i < sec.items.length);
    });
    var at = keep ? leaves.indexOf(keep.closest(".page-leaf")) : 0;
    cur = Math.max(0, at);
    show(cur);
    applyFilter();
    update();
  }

  function update() {
    where.textContent = innerWidth < 640
      ? (cur + 1) + " / " + leaves.length
      : "Page " + (cur + 1) + " of " + leaves.length;
    prev.disabled = cur <= 0;
    first.disabled = cur <= 0;
    next.disabled = cur >= leaves.length - 1;
  }

  // A page turn is a fold line that moves across the paper. The page in front
  // is cut along the line. The part past the line lies folded back over the page
  // as one smooth sheet. No copies or strips, so nothing shows as lines.
  function smooth(x) {
    return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
  }

  // An element whose right edge (side "l") or left edge (side "r") lies on the
  // fold line, so a plain horizontal gradient in it runs across the fold.
  function onFold(cls, side) {
    var box = el("div", cls);
    var inner = el("div", "fold-in fold-" + side);
    box.append(inner);
    return { box: box, inner: inner };
  }

  function placeOnFold(part, mx, my, angle, size) {
    var s = part.inner.style;
    s.width = size + "px";
    s.height = 2 * size + "px";
    s.top = my - size + "px";
    s.left = (part.inner.classList.contains("fold-l") ? mx - size : mx) + "px";
    s.transform = "rotate(" + angle + "rad)";
  }

  // Draws the turn at progress p: 0 is flat, 1 is turned over.
  function drawFold(f, p) {
    var W = f.W, H = f.H;
    var e = smooth(p);
    var x = W * (1 - e);
    // The bottom corner leads a little, most of all in the middle of the turn.
    var tilt = Math.min(H * 0.14 * Math.sin(Math.PI * p), x, W - x);
    var xt = x + tilt, xb = x - tilt;
    var mx = x, my = H / 2;
    var len = Math.hypot(xb - xt, H);
    var nx = H / len, ny = -(xb - xt) / len;
    function mirror(px, py) {
      var d = (px - mx) * nx + (py - my) * ny;
      return [px - 2 * d * nx, py - 2 * d * ny];
    }
    var c1 = mirror(W, 0), c2 = mirror(W, H);
    function pt(a, b) { return a.toFixed(1) + "px " + b.toFixed(1) + "px"; }
    f.top.style.clipPath = "polygon(0 0," + pt(xt, 0) + "," + pt(xb, H) + ",0 " + H + "px)";
    f.flap.box.style.clipPath = "polygon(" + pt(xt, 0) + "," + pt(c1[0], c1[1]) + "," +
      pt(c2[0], c2[1]) + "," + pt(xb, H) + ")";
    var angle = Math.atan2(xt - xb, H);
    var size = W + H;
    placeOnFold(f.flap, mx, my, angle, size);
    placeOnFold(f.cast, mx, my, angle, size);
    // Light on the folded part: dark at the fold, a soft highlight where it
    // curves, lighter at its free edge.
    var wf = Math.max(1, W - x);
    f.flap.inner.style.background =
      "linear-gradient(270deg, rgba(40,24,8,.34) 0px, rgba(40,24,8,.12) " + (wf * 0.12) + "px," +
      " rgba(255,246,224,.30) " + (wf * 0.45) + "px, rgba(40,24,8,.10) " + wf + "px)," +
      " linear-gradient(#e9d6ad, #e9d6ad)";
    // The shadow that the lifted page casts on the page under it.
    var reach = 24 + 90 * Math.sin(Math.PI * Math.min(1, p * 1.2));
    var dark = (0.5 * (1 - e) + 0.15).toFixed(3);
    f.cast.inner.style.background = "linear-gradient(90deg, rgba(20,12,4," + dark + ") 0px," +
      " rgba(20,12,4,0) " + reach + "px)";
    f.flapWrap.style.opacity = p > 0.9 ? ((1 - p) / 0.1).toFixed(3) : "1";
  }

  // Forward: the current page folds over to the left and shows the target
  // under it. Back: the target page unfolds from the left over the current one.
  function go(to) {
    to = Math.max(0, Math.min(leaves.length - 1, to));
    if (to === cur || busy) return;
    if (reduce.matches) {
      cur = to;
      show(cur);
      update();
      return;
    }
    busy = true;
    var fwd = to > cur;
    var top = fwd ? leaves[cur] : leaves[to];
    var under = fwd ? leaves[to] : leaves[cur];
    under.className = "page-leaf under";
    top.className = "page-leaf turning";
    var f = {
      W: stack.clientWidth,
      H: stack.clientHeight,
      top: top,
      flap: onFold("fold-flap", "l"),
      cast: onFold("fold-cast", "r"),
      flapWrap: el("div", "fold-wrap")
    };
    f.flapWrap.append(f.flap.box);
    stack.append(f.cast.box, f.flapWrap);
    var dur = Math.min(1300, 850 + stack.clientWidth / 4);
    var start = 0;
    cur = to;
    update();
    function frame(now) {
      if (!start) start = now;
      var t = Math.min(1, (now - start) / dur);
      drawFold(f, fwd ? t : 1 - t);
      if (t < 1) {
        requestAnimationFrame(frame);
        return;
      }
      f.cast.box.remove();
      f.flapWrap.remove();
      top.style.clipPath = "";
      show(cur);
      busy = false;
    }
    drawFold(f, fwd ? 0 : 1);
    requestAnimationFrame(frame);
  }

  window.gazetteShow = function (node) {
    var i = leaves.indexOf(node.closest(".page-leaf"));
    if (i < 0 || i === cur) return;
    cur = i;
    show(cur);
    update();
  };

  var all = [];
  sections.forEach(function (sec) { all = all.concat(sec.items); });
  all.forEach(function (r) { r._text = r.textContent.toLowerCase().replace(/\\s+/g, " "); });

  // Events that do not match stay on their page, dimmed and not clickable.
  function applyFilter() {
    var q = fText.value.trim().toLowerCase();
    var terms = q ? q.split(/\\s+/) : [];
    var cat = fCat.value;
    var area = fArea.value;
    var free = fFree.checked;
    var active = terms.length > 0 || !!cat || !!area || free;
    var hits = 0;
    var pages = [];
    all.forEach(function (r) {
      var ok = (!cat || r.dataset.cat === cat) &&
        (!area || ("," + r.dataset.areas + ",").indexOf("," + area + ",") >= 0) &&
        (!free || r.dataset.free === "1") &&
        terms.every(function (t) { return r._text.indexOf(t) >= 0; });
      r.classList.toggle("dim", !ok);
      if (ok) r.removeAttribute("tabindex"); else r.setAttribute("tabindex", "-1");
      r.setAttribute("aria-hidden", ok ? "false" : "true");
      if (!ok) return;
      hits++;
      var i = leaves.indexOf(r.closest(".page-leaf"));
      if (i >= 0 && pages.indexOf(i) < 0) pages.push(i);
    });
    toggle.classList.toggle("on", active);
    toggle.textContent = active ? "Filter · " + hits : "Filter";
    fResult.replaceChildren();
    if (!active) {
      fResult.textContent = "Showing all " + all.length + " notices.";
      return;
    }
    fResult.append(hits + " of " + all.length + " notices match.");
    if (!pages.length) return;
    pages.sort(function (a, b) { return a - b; });
    var list = el("span", "pages");
    list.append("On page:");
    pages.forEach(function (i) {
      var b = el("button", "ghost", String(i + 1));
      b.type = "button";
      b.addEventListener("click", function () { go(i); });
      list.append(b);
    });
    fResult.append(list);
  }

  function setPanel(open) {
    panel.classList.toggle("open", open);
    toggle.setAttribute("aria-expanded", open ? "true" : "false");
    if (open) fText.focus({ preventScroll: true });
  }
  toggle.addEventListener("click", function () {
    setPanel(!panel.classList.contains("open"));
  });
  // Capture phase, so the panel closes even when a page handler stops the event.
  document.addEventListener("pointerdown", function (ev) {
    if (!panel.classList.contains("open")) return;
    if (panel.contains(ev.target) || toggle.contains(ev.target)) return;
    setPanel(false);
  }, true);
  panel.querySelector(".fp-close").addEventListener("click", function () {
    setPanel(false);
    toggle.focus();
  });
  panel.querySelector(".fp-clear").addEventListener("click", function () {
    fText.value = "";
    fCat.value = "";
    fArea.value = "";
    fFree.checked = false;
    applyFilter();
    fText.focus();
  });
  [fText, fCat, fArea, fFree].forEach(function (c) {
    c.addEventListener("input", applyFilter);
    c.addEventListener("change", applyFilter);
  });

  prev.addEventListener("click", function () { go(cur - 1); });
  first.addEventListener("click", function () { go(0); });
  next.addEventListener("click", function () { go(cur + 1); });

  // A horizontal swipe or drag turns a page. It does not also open a story.
  var sx = null;
  var sy = 0;
  var swiped = false;
  stack.addEventListener("pointerdown", function (ev) {
    if (ev.pointerType === "mouse" && ev.button !== 0) return;
    sx = ev.clientX;
    sy = ev.clientY;
    swiped = false;
  });
  stack.addEventListener("pointerup", function (ev) {
    if (sx === null) return;
    var dx = ev.clientX - sx;
    var dy = ev.clientY - sy;
    sx = null;
    if (Math.abs(dx) > 50 && Math.abs(dx) > Math.abs(dy) * 1.3) {
      swiped = true;
      go(cur + (dx < 0 ? 1 : -1));
    }
  });
  stack.addEventListener("pointercancel", function () { sx = null; });
  stack.addEventListener("click", function (ev) {
    if (!swiped) return;
    swiped = false;
    ev.preventDefault();
    ev.stopPropagation();
  }, true);

  // A vertical wheel turns one page. Momentum events after a turn are ignored.
  var lock = 0;
  stack.addEventListener("wheel", function (ev) {
    if (ev.ctrlKey) return;
    ev.preventDefault();
    var d = Math.abs(ev.deltaX) > Math.abs(ev.deltaY) ? ev.deltaX : ev.deltaY;
    var now = Date.now();
    if (now < lock) { lock = Math.max(lock, now + 120); return; }
    if (Math.abs(d) < 4) return;
    lock = now + 1000;
    go(cur + (d > 0 ? 1 : -1));
  }, { passive: false });

  document.addEventListener("keydown", function (ev) {
    if (document.body.classList.contains("reading")) return;
    if (ev.key === "Escape" && panel.classList.contains("open")) {
      setPanel(false);
      toggle.focus();
      return;
    }
    if (ev.altKey || ev.ctrlKey || ev.metaKey) return;
    var t = ev.target;
    if (t.closest && t.closest("input, select, textarea")) return;
    if (ev.key === "ArrowRight" || ev.key === "PageDown") go(cur + 1);
    else if (ev.key === "ArrowLeft" || ev.key === "PageUp") go(cur - 1);
    else if (ev.key === "Home") go(0);
    else if (ev.key === "End") go(leaves.length - 1);
    else return;
    ev.preventDefault();
  });

  function size() {
    return stack.clientWidth + "x" + Math.round(stack.clientHeight / 40);
  }
  var timer = 0;
  addEventListener("resize", function () {
    clearTimeout(timer);
    timer = setTimeout(function () {
      if (size() === lastSize || busy) return;
      lastSize = size();
      build();
    }, 180);
  });
  lastSize = size();
  build();
})();
`;

// Progressive enhancement: without JS each notice is a plain link to /event/:id.
const SCRIPT = `
(function () {
  var reader = document.getElementById("reader");
  if (!reader || !reader.animate || !window.history.pushState) return;
  var slot = reader.querySelector(".reader-slot");
  var backdrop = reader.querySelector(".reader-backdrop");
  var main = document.querySelector("main");
  var reduce = matchMedia("(prefers-reduced-motion: reduce)");
  var wide = matchMedia("(min-width: 860px)");
  var EASE = "cubic-bezier(.2,.7,.2,1)";
  var LIFT = "cubic-bezier(.25,.1,.25,1)";
  var TURN = "cubic-bezier(.45,0,.25,1)";
  var DROP = "cubic-bezier(.5,0,.75,0)";
  var homeTitle = document.title;
  var current = null;
  var busy = false;
  var closeQueued = false;

  function linkFor(id) {
    return document.querySelector('a.rubric[data-event="' + id + '"]');
  }

  function geometry(link) {
    var spread = slot.querySelector(".spread");
    var leafR = spread.querySelector(".leaf-r");
    var s = spread.getBoundingClientRect();
    var r = leafR.getBoundingClientRect();
    var isWide = wide.matches;
    var paperW = isWide ? r.width : s.width;
    var ox = s.width / 2;
    var oy = Math.min(isWide ? r.height : s.height, innerHeight * 0.8) / 2;
    spread.style.transformOrigin = ox + "px " + oy + "px";
    var fold = " translateX(" + (isWide ? -r.width / 2 : 0) + "px)";
    var from = "translate(0px,0px) scale(.5) rotate(-3deg)" + fold;
    if (link) {
      var a = link.getBoundingClientRect();
      var dx = a.left + a.width / 2 - (s.left + ox);
      var dy = a.top + a.height / 2 - (s.top + oy);
      from = "translate(" + dx + "px," + dy + "px) scale(" + a.width / paperW + ") rotate(-3deg)" + fold;
    }
    return {
      wide: isWide,
      spread: spread,
      leafL: spread.querySelector(".leaf-l"),
      leafR: leafR,
      from: from,
      fromOpacity: link ? 1 : 0,
      folded: "translate(0px,0px) scale(1) rotate(0deg)" + fold,
      flat: "translate(0px,0px) scale(1) rotate(0deg) translateX(0px)"
    };
  }

  // The left leaf turns over the right page like a book page: it speeds up and
  // slows down smoothly, its own face darkens while it stands up, and it casts a
  // shadow on the page under it.
  function turnLeaf(g, opening, delay, duration) {
    var shade = g.leafL.querySelector(".leaf-shade");
    var under = g.leafR.querySelector(".page-shade");
    var turn = [
      { transform: "rotateY(180deg)" },
      { transform: "rotateY(90deg)", offset: 0.5 },
      { transform: "rotateY(0deg)" }
    ];
    var dark = [{ opacity: 0 }, { opacity: 1, offset: 0.5 }, { opacity: 0 }];
    var cast = [{ opacity: 1 }, { opacity: 0.6, offset: 0.5 }, { opacity: 0 }];
    if (!opening) {
      turn.reverse();
      cast.reverse();
      turn.forEach(function (f, i) { f.offset = i / 2; });
      cast.forEach(function (f, i) { f.offset = i / 2; });
    }
    var opts = { duration: duration, delay: delay, easing: TURN,
      fill: opening ? "backwards" : "forwards" };
    g.spread.classList.add("turning");
    var out = [g.leafL.animate(turn, opts)];
    out[0].finished.then(function () {
      if (opening) g.spread.classList.remove("turning");
    }, function () {});
    if (shade) out.push(shade.animate(dark, opts));
    if (under) out.push(under.animate(cast, opts));
    return out;
  }

  function settled(anims) {
    return Promise.all(anims.map(function (x) { return x.finished; }));
  }

  function open(id, push) {
    var tpl = document.getElementById("ev-" + id);
    if (!tpl) { location.assign("/event/" + id); return; }
    if (busy || current) return;
    busy = true;
    var link = linkFor(id);
    if (link && !push && window.gazetteShow) window.gazetteShow(link);
    current = { id: id, link: link };
    slot.replaceChildren(tpl.content.cloneNode(true));
    reader.hidden = false;
    if (window.gazetteBalance) window.gazetteBalance(slot.querySelector(".spread"));
    reader.scrollTop = 0;
    document.body.classList.add("reading");
    if (main) main.inert = true;
    if (push) history.pushState({ event: id }, "", "/event/" + id);
    document.title = tpl.dataset.title || homeTitle;
    function done() {
      busy = false;
      reader.querySelector(".reader-close").focus({ preventScroll: true });
      if (closeQueued) { closeQueued = false; close(); }
    }
    if (reduce.matches) { done(); return; }
    var g = geometry(link);
    var lift = 560;
    var anims = [
      backdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: "ease-out" }),
      g.spread.animate([
        { transform: g.from, opacity: g.fromOpacity, easing: LIFT },
        { transform: g.folded, opacity: 1, offset: 0.4, easing: TURN },
        { transform: g.flat, opacity: 1 }
      ], { duration: lift / 0.4 })
    ];
    if (g.wide) anims = anims.concat(turnLeaf(g, true, lift, lift / 0.4 - lift));
    else {
      anims.push(g.leafR.animate(
        [{ transform: "rotateX(-90deg)", opacity: 0 }, { transform: "rotateX(0deg)", opacity: 1 }],
        { duration: 650, delay: 520, easing: EASE, fill: "backwards" }
      ));
    }
    settled(anims).then(done, done);
  }

  function close() {
    if (!current) return;
    if (busy) { closeQueued = true; return; }
    busy = true;
    var link = current.link && document.body.contains(current.link) ? current.link : null;
    var anims = [];
    function finish() {
      anims.forEach(function (x) { x.cancel(); });
      reader.hidden = true;
      slot.replaceChildren();
      document.body.classList.remove("reading");
      if (main) main.inert = false;
      document.title = homeTitle;
      if (link) link.focus({ preventScroll: true });
      current = null;
      busy = false;
    }
    if (reduce.matches) { finish(); return; }
    var wait = 0;
    if (reader.scrollTop > 0) {
      reader.scrollTo({ top: 0, behavior: "smooth" });
      wait = 380;
    }
    setTimeout(function () {
      var g = geometry(link);
      anims.push(backdrop.animate([{ opacity: 1 }, { opacity: 0 }],
        { duration: 700, delay: 450, easing: "ease-in", fill: "forwards" }));
      anims.push(g.spread.animate([
        { transform: g.flat, opacity: 1, easing: TURN },
        { transform: g.folded, opacity: 1, offset: 0.55, easing: DROP },
        { transform: g.from, opacity: g.fromOpacity }
      ], { duration: 1160, fill: "forwards" }));
      if (g.wide) {
        anims = anims.concat(turnLeaf(g, false, 0, 640));
      } else {
        anims.push(g.leafR.animate(
          [{ transform: "rotateX(0deg)", opacity: 1 }, { transform: "rotateX(-90deg)", opacity: 0 }],
          { duration: 450, easing: EASE, fill: "forwards" }
        ));
      }
      settled(anims).then(finish, finish);
    }, wait);
  }

  function requestClose() {
    if (history.state && history.state.event) history.back();
    else close();
  }

  history.replaceState(null, "");

  document.addEventListener("click", function (ev) {
    var a = ev.target.closest && ev.target.closest("a.rubric");
    if (!a || ev.defaultPrevented || ev.button !== 0) return;
    if (ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return;
    ev.preventDefault();
    open(a.dataset.event, true);
  });

  reader.addEventListener("click", function (ev) {
    var t = ev.target;
    if (t.closest(".reader-close") || t.closest("[data-close]")) {
      ev.preventDefault();
      requestClose();
    } else if (t === reader || t === slot || t === backdrop) {
      requestClose();
    }
  });

  document.addEventListener("keydown", function (ev) {
    if (ev.key === "Escape" && current) requestClose();
  });

  addEventListener("popstate", function (ev) {
    var id = ev.state && ev.state.event;
    if (id && !current) open(id, false);
    else if (!id && current) close();
  });
})();
`;

export interface Viewer {
  username: string;
}

function nav(viewer: Viewer | null): string {
  const right = viewer
    ? `<a href="/account">${e(viewer.username)}</a>
<form method="post" action="/logout" class="inline"><button class="link">Log out</button></form>`
    : '<a href="/login">Log in</a> <a href="/register">Register</a>';
  return `<nav><a href="/">${PAPER_NAME}</a><span>${right}</span></nav>`;
}

export function page(
  title: string,
  body: string,
  viewer: Viewer | null = null,
  extra = "",
  bodyClass = "",
): string {
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="color-scheme" content="light">
<title>${e(title)}</title>
<link rel="preload" href="/fonts/old-standard.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/playfair-display.woff2" as="font" type="font/woff2" crossorigin>
<style>${CSS}</style>
</head>
<body${bodyClass ? ` class="${bodyClass}"` : ""}>
<main>
${nav(viewer)}
${body}
<footer class="muted">Data: <a href="https://ja.kyoto.travel/event/">ja.kyoto.travel</a> and
<a href="https://kyoto.travel/en/events/">kyoto.travel</a> (© City of Kyoto and Kyoto City
Tourism Association). (MT) = machine translation. Check the official site before you go.</footer>
</main>
${extra}
</body>
</html>`;
}

// Linked from ja.kyoto.travel, not copied. no-referrer keeps this site's URLs
// out of the source site's logs. The URL is used as is, so an animated GIF
// source stays animated. A broken image hides its frame.
// The source site serves a "no image" picture for events without a photo.
function photoUrl(r: EventRow): string | null {
  const src = safeUrl(r.image_url);
  return src && !/\/noimage[^/]*$/i.test(src) ? src : null;
}

function image(r: EventRow, cls: string): string {
  const src = photoUrl(r);
  if (!src) return "";
  return `<img class="${cls}" src="${e(src)}" alt="" loading="lazy" decoding="async"
referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('gone')">`;
}

function hero(r: EventRow): string {
  if (!photoUrl(r)) return "";
  return `<figure class="hero">${image(r, "")}
<figcaption>Photo: <a href="${e(detailUrl(r.event_id))}" rel="noopener">ja.kyoto.travel</a>
</figcaption></figure>`;
}

function mtMark(r: EventRow): string {
  return r.title_en_source === "mt" ? ' <span class="mt">(MT)</span>' : "";
}

type Status = "on" | "soon";

function statusTag(r: EventRow, status: Status): string {
  if (status === "on") return '<span class="tag on">On now</span>';
  const opens = r.start_date ? `Opens ${shortDate(r.start_date).replace(/ \d{4}$/, "")}` : "Soon";
  return `<span class="tag soon">${e(opens)}</span>`;
}

function kicker(r: EventRow, status?: Status): string {
  const category = categoryEn(r.category_ja) ?? r.category_ja;
  const parts = [category, areasLabel(r.areas_ja)].filter(Boolean) as string[];
  const tag = status ? statusTag(r, status) : "";
  if (!tag && !parts.length) return "";
  return `<div class="kicker">${tag}${parts.map(e).join(" · ")}</div>`;
}

function dateWords(start: string | null, end: string | null): string {
  if (!start) return "on dates that the source page gives";
  if (!end || end === start) return `on ${shortDate(start)}`;
  return `from ${shortDate(start)} to ${shortDate(end)}`;
}

function firstLine(text: string | null): string | null {
  const line = text?.split("\n").find((l) => l.trim());
  return line ? line.trim() : null;
}

// A short description from the list data, for events that have no English
// summary yet.
export function blurb(r: EventRow): string {
  const category = categoryEn(r.category_ja) ?? "An event";
  const area = areasLabel(r.areas_ja);
  const parts = [`${category} in ${area ?? "Kyoto"}, ${dateWords(r.start_date, r.end_date)}.`];
  const venue = r.venue_en ?? r.venue_ja;
  if (venue) parts.push(`Venue: ${venue}.`);
  const hours = firstLine(r.hours_en ?? r.hours_ja);
  if (hours) parts.push(`Hours: ${hours}.`);
  const price = priceLabel(r);
  if (price) parts.push(`Admission: ${price}.`);
  return parts.join(" ");
}

function rubric(r: EventRow, status: Status): string {
  const titleEn = r.title_en ? `${e(r.title_en)}${mtMark(r)}` : e(r.title_ja);
  const venue = r.venue_en ?? r.venue_ja;
  const price = priceLabel(r);
  const plate = photoUrl(r) ? `<figure class="plate">${image(r, "thumb")}</figure>` : "";
  const byline = [
    `<b>${e(formatRange(r.start_date, r.end_date))}</b>`,
    venue ? e(venue) : "",
    price ? e(price) : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const own = excerpt(r.description_en, 600) ?? r.summary_en;
  const text = own ?? blurb(r);
  const cls = own ? (text.length > 220 ? "lede long" : "lede") : "lede auto";
  const lede = `<p class="${cls}">${e(text)}</p>`;
  const data = `data-cat="${e(r.category_ja ?? "")}" data-areas="${e(r.areas_ja ?? "")}"
data-free="${r.is_free === 1 ? 1 : 0}" data-status="${status}"`;
  return `<a class="rubric" href="/event/${r.event_id}" data-event="${r.event_id}" ${data}>
<div class="r-in">
${plate}
<div class="r-text">
${kicker(r, status)}
<h3 class="headline">${titleEn}</h3>
${r.title_en ? `<p class="deck" lang="ja">${e(r.title_ja)}</p>` : ""}
<p class="byline">${byline}</p>
${lede}
</div>
</div>
</a>`;
}

function options(map: Record<string, string>, selected: string | null): string {
  return Object.entries(map)
    .map(([ja, en]) => {
      const sel = ja === selected ? " selected" : "";
      return `<option value="${e(ja)}"${sel}>${e(en)} / ${e(ja)}</option>`;
    })
    .join("");
}

const MONTHS = "Jan.,Feb.,Mar.,Apr.,May,Jun.,Jul.,Aug.,Sep.,Oct.,Nov.,Dec.".split(",");

function shortDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return `${d.getUTCDate()} ${MONTHS[d.getUTCMonth()]} ${d.getUTCFullYear()}`;
}

function weekday(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return "Morning";
  return d.toLocaleDateString("en-US", { weekday: "long", timeZone: "UTC" });
}

function syncLabel(stamp: string | null): string {
  if (!stamp) return "Not synced yet";
  const t = Date.parse(stamp);
  if (Number.isNaN(t)) return `Synced ${stamp}`;
  return `Synced ${new Date(t + 9 * 3_600_000).toISOString().slice(11, 16)} JST`;
}

function roman(n: number): string {
  const table: [number, string][] = [[10, "X"], [9, "IX"], [5, "V"], [4, "IV"], [1, "I"]];
  let out = "";
  let left = Math.max(1, Math.min(39, n));
  for (const [v, sym] of table) {
    while (left >= v) {
      out += sym;
      left -= v;
    }
  }
  return out;
}

// A seal with a torii gate under a rising sun, drawn in ink.
const EMBLEM = (() => {
  const rays = Array.from({ length: 13 }, (_, i) => {
    const a = Math.PI + (i + 1) * (Math.PI / 14);
    const x1 = (60 + 22 * Math.cos(a)).toFixed(1);
    const y1 = (58 + 22 * Math.sin(a)).toFixed(1);
    const x2 = (60 + 44 * Math.cos(a)).toFixed(1);
    const y2 = (58 + 44 * Math.sin(a)).toFixed(1);
    return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}"/>`;
  }).join("");
  return `<svg class="emblem" viewBox="0 0 120 120" aria-hidden="true"><g fill="none"
stroke="currentColor"><circle cx="60" cy="60" r="57" stroke-width="2.5"/>
<circle cx="60" cy="60" r="51" stroke-width="1"/><g stroke-width="1.6">${rays}</g>
<path d="M60 58 m-18 0 a18 18 0 0 1 36 0" fill="#e8d3a8" stroke-width="2"/>
<path d="M26 46 Q60 38 94 46" stroke-width="6" stroke-linecap="round"/>
<line x1="33" y1="56" x2="87" y2="56" stroke-width="4"/>
<line x1="44" y1="47" x2="42" y2="92" stroke-width="6"/>
<line x1="76" y1="47" x2="78" y2="92" stroke-width="6"/>
<line x1="60" y1="43" x2="60" y2="56" stroke-width="3"/>
<line x1="24" y1="94" x2="96" y2="94" stroke-width="2.5"/>
<line x1="32" y1="99" x2="88" y2="99" stroke-width="1"/></g></svg>`;
})();

function issueNumber(iso: string): number {
  const d = Date.parse(`${iso}T00:00:00Z`);
  const jan1 = Date.parse(`${iso.slice(0, 4)}-01-01T00:00:00Z`);
  return Number.isNaN(d) ? 1 : Math.floor((d - jan1) / 86_400_000) + 1;
}

// Without JS this is the page layout. With JS the paging script moves the
// rubrics into pages and removes this element.
function section(
  title: string,
  note: string,
  rows: [EventRow, Status][],
): string {
  const rubrics = rows.length
    ? `<div class="pool-grid">\n${rows.map(([r, s]) => rubric(r, s)).join("\n")}\n</div>`
    : '<p class="empty">No notices in this edition.</p>';
  return `<section class="pool" data-title="${e(title)}"
data-note="${e(note)}">
<h2 class="section-head"><span class="title">${e(title)}</span><span class="count">${e(note)}</span></h2>
${rubrics}
</section>`;
}

const FILLERS = `<template id="fillers">
<div class="filler"><div class="ad"><div class="ad-head">Notices by Telegram</div>
<p class="ad-body">Choose your areas. Get new events every morning.</p>
<a href="/account">Set it up →</a></div></div>
<div class="filler"><div class="ad"><div class="ad-head">Check before you go</div>
<p class="ad-body">Dates and prices can change. Read the official site.</p></div></div>
<div class="filler"><div class="ad"><div class="ad-head">Kyoto by season</div>
<p class="ad-body">Plum in February. Cherry in April. Maple in November.</p></div></div>
<div class="filler"><div class="ad"><div class="ad-head">Printed daily</div>
<p class="ad-body">New notices come each morning from ja.kyoto.travel.</p></div></div>
</template>`;

function pager(today: string): string {
  return `<div class="paper" id="paper" data-name="${PAPER_NAME}" data-date="${e(shortDate(today))}">
<div class="stack"></div>
<div class="pager">
<span class="turns"><button type="button" class="turn first" aria-label="First page"><span aria-hidden="true">◀◀</span><span class="lbl"> First</span></button>
<button type="button" class="turn prev" aria-label="Previous page">◀ Prev</button></span>
<span class="where" aria-live="polite"></span>
<button type="button" class="ghost filter-toggle" aria-expanded="false"
aria-controls="filter-panel">Filter</button>
<button type="button" class="turn next" aria-label="Next page">Next ▶</button>
<div class="filter-panel" id="filter-panel" role="region" aria-label="Filter events">
<div class="fp-head"><b>Find in this edition</b>
<button type="button" class="link fp-close">Close ✕</button></div>
<div class="fp-row">
<input type="search" id="fp-text" placeholder="Search titles, venues, words" aria-label="Text">
<select id="fp-cat" aria-label="Category"><option value="">All categories</option>${options(
    CATEGORY_EN,
    null,
  )}</select>
<select id="fp-area" aria-label="Area"><option value="">All areas</option>${options(
    AREA_EN,
    null,
  )}</select>
<label><input type="checkbox" id="fp-free"> Free only</label>
<button type="button" class="ghost fp-clear">Clear</button>
</div>
<p class="fp-result" aria-live="polite"></p>
</div>
</div>
</div>`;
}

function row(label: string, en: string | null, ja: string | null): string {
  if (!en && !ja) return "";
  return `<tr><th>${e(label)}</th><td>${e(en ?? "—")}</td><td lang="ja">${e(ja ?? "—")}</td></tr>`;
}

function link(label: string, url: string | null): string {
  const safe = safeUrl(url);
  return safe ? `<a href="${e(safe)}" rel="noopener" target="_blank">${e(label)}</a>` : "";
}

// The two facing pages of one event. The back of the left page is the folded
// front cover that shows during the open and close animation.
// The start of a text, cut at a word end.
export function excerpt(text: string | null, max: number): string | null {
  if (!text) return null;
  const flat = text.replace(/\s+/g, " ").trim();
  if (flat.length <= max) return flat;
  const cut = flat.slice(0, max);
  const end = cut.lastIndexOf(" ");
  return `${(end > max * 0.6 ? cut.slice(0, end) : cut).replace(/[\s,.;:]+$/, "")}…`;
}

// A blank line starts a paragraph. A single newline is a line break, so lists
// such as a concert programme stay compact.
function paragraphs(text: string): string {
  return text
    .split(/\n\s*\n/)
    .map((t) => t.trim())
    .filter(Boolean)
    .map((t) => `<p>${t.split("\n").map((line) => e(line.trim())).join("<br>")}</p>`)
    .join("");
}

// The full description. Until the English text is ready, the Japanese text shows.
// English first. The button beside the heading shows the Japanese original.
export function story(r: EventRow): string {
  if (r.description_en) {
    const toggle = r.description_ja
      ? `<button type="button" class="tr-toggle" data-story-toggle aria-pressed="false"
title="Show the original Japanese text">文A 日本語</button>`
      : "";
    const ja = r.description_ja
      ? `<div class="story" lang="ja" hidden>${paragraphs(r.description_ja)}</div>`
      : "";
    return `<div class="story-box">
<h3 class="box-head story-head"><span>The full story <span class="mt">(MT)</span></span>${toggle}</h3>
<div class="story" lang="en">${paragraphs(r.description_en)}</div>
${ja}
</div>`;
  }
  if (r.description_ja) {
    return `<div class="story-box">
<h3 class="box-head story-head"><span>The full story</span></h3>
<p class="story-note">The English translation is not ready yet. The original Japanese text follows.</p>
<div class="story" lang="ja">${paragraphs(r.description_ja)}</div>
</div>`;
  }
  return "";
}

const STORY_SCRIPT = `
document.addEventListener("click", function (ev) {
  var b = ev.target.closest && ev.target.closest("[data-story-toggle]");
  if (!b) return;
  var box = b.closest(".story-box");
  var ja = b.getAttribute("aria-pressed") !== "true";
  box.querySelector('.story[lang="en"]').hidden = ja;
  box.querySelector('.story[lang="ja"]').hidden = !ja;
  b.setAttribute("aria-pressed", String(ja));
  b.textContent = ja ? "文A English" : "文A 日本語";
  b.title = ja ? "Show the English translation" : "Show the original Japanese text";
  window.gazetteBalance(b.closest(".spread"));
});

// The facts box and the full story can sit on either page. Each layout is
// measured, and the one with the most even page heights wins. On narrow
// screens the pages stack, so all of it stays on the right page.
window.gazetteBalance = function (spread) {
  if (!spread) return;
  var front = spread.querySelector(".leaf-l .front");
  var right = spread.querySelector(".leaf-r");
  var folio = right && right.querySelector(":scope > .folio");
  if (!front || !folio) return;
  var blocks = [spread.querySelector(".glance"), spread.querySelector(".story-box")]
    .filter(Boolean);
  function place(mask) {
    var anchor = folio;
    blocks.forEach(function (b, i) {
      if (mask & (1 << i)) {
        front.append(b);
      } else {
        anchor.after(b);
        anchor = b;
      }
    });
  }
  if (!matchMedia("(min-width: 860px)").matches) { place(0); return; }
  spread.classList.add("measure");
  var best = 0;
  var bestGap = Infinity;
  for (var mask = 0; mask < 1 << blocks.length; mask++) {
    place(mask);
    var gap = Math.abs(front.offsetHeight - right.offsetHeight);
    if (gap < bestGap - 24) { best = mask; bestGap = gap; }
  }
  place(best);
  spread.classList.remove("measure");
};

(function () {
  var t = 0;
  function all() {
    document.querySelectorAll(".spread").forEach(window.gazetteBalance);
  }
  all();
  addEventListener("resize", function () {
    clearTimeout(t);
    t = setTimeout(all, 150);
  });
})();`;

function cover(r: EventRow, today: string, title: string): string {
  const status: Status = r.start_date && r.start_date > today ? "soon" : "on";
  const stampText = status === "on"
    ? "On now"
    : `Opens ${formatRange(r.start_date, null)}`;
  const stamp = `<span class="cover-stamp ${status}">${e(stampText)}</span>`;
  const areas = (r.areas_ja ?? "").split(",").filter(Boolean);
  const facts = [
    ["When", formatRange(r.start_date, r.end_date)],
    ["Where", firstLine(r.venue_en ?? r.venue_ja)],
    ["Admission", priceLabel(r)],
    ["Area", areas.map((a) => areaEn(a) ?? a).join(", ")],
  ]
    .filter(([, v]) => v)
    .map(([k, v]) => `<div><dt>${e(k as string)}</dt><dd>${e(v as string)}</dd></div>`)
    .join("");
  const teaser = excerpt(r.description_en, 1400) ?? r.summary_en ?? blurb(r);
  return `<div class="cover-mast">${PAPER_NAME}</div>
<div class="cover-line"><span>Kyoto</span><span>${e(shortDate(today))}</span>
<span>Notice No. ${r.event_id}</span><span>${e(weekday(today))} edition</span></div>
<div class="cover-extra">EXTRA</div>
<div class="cover-head">${e(title)}</div>
${r.title_en ? `<p class="cover-deck" lang="ja">${e(r.title_ja)}</p>` : ""}
<figure class="cover-photo${photoUrl(r) ? "" : " gone"}">${EMBLEM}${image(r, "")}${stamp}</figure>
${facts ? `<dl class="cover-facts">${facts}</dl>` : ""}
<div class="cover-teaser"><p>${e(teaser)}</p></div>
<div class="cover-more">Continued inside ▸</div>
<div class="cover-orn">❧ ✦ ❧</div>`;
}

function spread(r: EventRow, headingTag: "h1" | "h2", today: string): string {
  const title = r.title_en ?? r.title_ja;
  const areas = (r.areas_ja ?? "").split(",").filter(Boolean);
  const areasEn = areas.map((a) => areaEn(a) ?? a).join(", ");
  const venue = r.venue_en ?? r.venue_ja;
  const price = priceLabel(r);
  const dates = formatRange(r.start_date, r.end_date);
  const links = [
    link("Japanese source page", detailUrl(r.event_id)),
    link("English source page", r.source_url_en),
    link("Official site", r.official_url),
  ]
    .filter(Boolean)
    .map((a) => `<li>${a}</li>`)
    .join("");
  const glance = [
    ["When", dates],
    ["Where", venue],
    ["Admission", price],
  ]
    .filter(([, v]) => v)
    .map(([k, v]) => `<div><dt>${e(k as string)}</dt><dd>${e(v as string)}</dd></div>`)
    .join("");
  const lede = r.summary_en
    ? `<p class="lede">${e(r.summary_en)} <span class="mt">(MT summary)</span></p>`
    : `<p class="lede">${e(blurb(r))}</p>`;
  return `<div class="spread">
<div class="leaf leaf-l">
<div class="face front">
<div class="folio"><span>${PAPER_NAME}</span><span>Notice No. ${r.event_id}</span></div>
${kicker(r)}
<${headingTag} class="big-head${title.length > 60 ? " long" : ""}">${e(title)}${mtMark(r)}</${headingTag}>
${r.title_en ? `<p class="deck" lang="ja">${e(r.title_ja)}</p>` : ""}
${hero(r)}
${lede}
</div>
<div class="face back" aria-hidden="true">
${cover(r, today, title)}
</div>
<div class="leaf-shade" aria-hidden="true"></div>
</div>
<div class="leaf leaf-r page">
<div class="page-shade" aria-hidden="true"></div>
<div class="folio"><span>The particulars</span><span>${e(dates)}</span></div>
${glance ? `<dl class="glance">${glance}</dl>` : ""}
${story(r)}
<h3 class="box-head">In full</h3>
<table>
<thead><tr><th></th><th>English</th><th>日本語</th></tr></thead>
<tbody>
<tr><th>Dates</th><td>${e(dates)}</td>
<td lang="ja">${e(r.date_text_ja ?? "—")}</td></tr>
${row("Hours", r.hours_en, r.hours_ja)}
${row("Closed", r.closed_en, r.closed_ja)}
${row("Venue", r.venue_en, r.venue_ja)}
${row("Access", r.access_en, r.access_ja)}
${row("Price", r.is_free === 1 ? "Free" : r.price_en, r.price_ja)}
${row("Area", areasEn || null, areas.join(", ") || null)}
${row("Category", categoryEn(r.category_ja), r.category_ja)}
${row("Phone", r.phone, r.phone)}
</tbody>
</table>
${links ? `<h3 class="box-head">See also</h3><ul class="see-also">${links}</ul>` : ""}
<a class="fold" href="/" data-close>← Fold the paper</a>
</div>
</div>`;
}

export function renderHome(
  now: EventRow[],
  soon: EventRow[],
  today: string,
  soonDays: number,
  lastSync: string | null,
  viewer: Viewer | null = null,
): string {
  const year = Number(today.slice(0, 4));
  const vol = Number.isNaN(year) ? "I" : roman(year - 2025);
  const masthead = `<header class="masthead">
<div class="mh-tags"><span>All the events from Kyoto</span><span class="orn">❦</span>
<span>The city's own event paper</span></div>
<h1 class="mh-title"><span class="mh-word">Kyoto</span>${EMBLEM}<span class="mh-word">Gazette</span></h1>
<div class="dateline"><span class="opt">Printed in Kyoto</span><span class="opt2">${e(weekday(today))} edition</span>
<span>${e(shortDate(today))}</span><span class="opt">Vol. ${vol}</span><span>No. ${issueNumber(
    today,
  )}</span><span class="opt">${e(syncLabel(lastSync))}</span><span>Price: free</span></div>
</header>`;
  // One list: events on now first, then the ones that open soon. A tag on
  // each story tells which.
  const seen = new Set<number>();
  const rows = [
    ...now.map((r): [EventRow, Status] => [r, "on"]),
    ...soon.map((r): [EventRow, Status] => [r, "soon"]),
  ].filter(([r]) => !seen.has(r.event_id) && seen.add(r.event_id));
  const note = `${now.length} on now · ${soon.length} opening in ${soonDays} days`;
  const templates = rows
    .map(([r]) => r)
    .map(
      (r) =>
        `<template id="ev-${r.event_id}" data-title="${e(r.title_en ?? r.title_ja)}">${spread(
          r,
          "h2",
          today,
        )}</template>`,
    )
    .join("\n");
  const reader = `<div class="reader" id="reader" hidden role="dialog" aria-modal="true"
aria-label="Event details">
<div class="reader-backdrop"></div>
<button class="reader-close" type="button">✕ Fold</button>
<div class="reader-slot"></div>
</div>
${FILLERS}
${templates}
<script>${PAPER_SCRIPT}</script>
<script>${SCRIPT}</script>
<script>${STORY_SCRIPT}</script>`;
  const body = `<script>document.documentElement.classList.add("js")</script>
${masthead}
${section("On now & opening soon", note, rows)}
${pager(today)}`;
  return page("Kyoto events", body, viewer, reader, "home");
}

export function renderEvent(r: EventRow, viewer: Viewer | null = null): string {
  const body = `<div class="standalone">
<a class="back-link" href="/">← Back to the front page</a>
${spread(r, "h1", todayJst())}
</div>`;
  const extra = `<script>document.documentElement.classList.add("js")</script>
<script>${STORY_SCRIPT}</script>`;
  return page(r.title_en ?? r.title_ja, body, viewer, extra);
}
