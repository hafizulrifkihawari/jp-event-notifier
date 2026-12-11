import { AREA_EN, CATEGORY_EN, areaEn, categoryEn } from "../config";
import type { EventRow } from "../db";
import { areasLabel, priceLabel } from "../notify/format";
import { detailUrl } from "../scrape/jaDetail";
import { formatRange } from "../util/date";
import { escapeHtml as e } from "../util/html";

const PAPER_NAME = "The Kyoto Event Gazette";

// Only http(s) links reach an href.
function safeUrl(url: string | null): string | null {
  return url && /^https?:\/\//i.test(url) ? url : null;
}

const NOISE =
  "url(\"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='180' height='180'%3E" +
  "%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='2' " +
  "stitchTiles='stitch'/%3E%3CfeColorMatrix values='0 0 0 0 .25 0 0 0 0 .2 0 0 0 0 .12 0 0 0 .09 0'/%3E" +
  "%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E\")";

const CSS = `
:root {
  color-scheme: light;
  --paper: #f3ebd7; --paper-2: #ede2c8; --ink: #1f1b16; --ink-soft: #4a4238;
  --muted: #6d6253; --rule: #2a241d; --hair: #2a241d55; --accent: #8e1b1b;
  --serif: "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, "Hiragino Mincho ProN",
    "Yu Mincho", "Noto Serif JP", serif;
  --display: "Bodoni 72", Didot, "Bodoni MT", "Playfair Display", Georgia, serif;
  --noise: ${NOISE};
}
* { box-sizing: border-box; }
html { background: #d9ccb0; }
body { font: 17px/1.55 var(--serif); color: var(--ink); margin: 0 auto; max-width: 1320px;
  padding: 18px clamp(12px, 3vw, 36px) 32px;
  background: var(--noise), radial-gradient(ellipse at 50% 0%, #f7f0de 0%, var(--paper) 55%,
    var(--paper-2) 100%);
  box-shadow: 0 0 0 1px #0001, 0 10px 40px #0003; min-height: 100vh; }
body.reading { overflow: hidden; }
a { color: var(--accent); }
h1, h2, h3 { font-family: var(--display); line-height: 1.1; }
.muted { color: var(--muted); font-size: .9rem; }

/* Top strip */
nav { display: flex; justify-content: space-between; align-items: center; gap: 12px;
  font: 600 .72rem/1 var(--serif); letter-spacing: .16em; text-transform: uppercase;
  border-bottom: 1px solid var(--rule); padding-bottom: 8px; }
nav a { color: var(--ink); text-decoration: none; }
nav a:hover { text-decoration: underline; }
nav span { display: flex; gap: 14px; align-items: center; white-space: nowrap; }
form.inline { display: inline; margin: 0; }
button.link { border: 0; background: none; color: var(--ink); padding: 0; cursor: pointer;
  font: inherit; letter-spacing: inherit; text-transform: inherit; }
button.link:hover { text-decoration: underline; }

/* Masthead */
.masthead { text-align: center; padding: 18px 0 0; }
.masthead .ears { display: flex; justify-content: space-between; gap: 12px; align-items: end; }
.ear { border: 1px solid var(--rule); padding: 6px 10px; font-size: .72rem; line-height: 1.3;
  text-transform: uppercase; letter-spacing: .08em; max-width: 170px; text-align: center; }
.masthead h1 { flex: 1; font-size: clamp(2.2rem, 7.4vw, 5.6rem); margin: 4px 0 6px; font-weight: 900;
  letter-spacing: -.01em; }
.masthead .motto { font-style: italic; color: var(--ink-soft); margin: 0 0 8px; }
.dateline { display: flex; justify-content: space-between; flex-wrap: wrap; gap: 4px 16px;
  border-top: 3px double var(--rule); border-bottom: 3px double var(--rule); padding: 5px 2px;
  font-size: .78rem; text-transform: uppercase; letter-spacing: .1em; }
@media (max-width: 640px) {
  .ear { display: none; }
  .masthead .ears { justify-content: center; }
  .section-head { grid-template-columns: auto 1fr; }
  .section-head .count { grid-column: 1 / -1; }
}

/* Forms */
form { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; margin: 12px 0; }
select, button, input { font: inherit; color: var(--ink); }
select { background: transparent; border: 1px solid var(--hair); padding: 4px 6px;
  max-width: 100%; min-width: 0; }
button { background: var(--ink); color: var(--paper); border: 0; padding: 6px 14px;
  text-transform: uppercase; letter-spacing: .12em; font-size: .75rem; cursor: pointer; }
button:hover { background: var(--accent); }

/* Sections */
.section-head { display: grid; grid-template-columns: auto 1fr auto; align-items: center;
  gap: 14px; margin: 0 0 14px; font-size: clamp(1.4rem, 3vw, 2rem); text-transform: uppercase;
  letter-spacing: .04em; }
.section-head .tab { background: var(--ink); color: var(--paper); font: 700 .7rem var(--serif);
  letter-spacing: .2em; padding: 6px 10px; }
.section-head .count { font: italic 400 .9rem var(--serif); text-transform: none;
  color: var(--muted); letter-spacing: 0; }
.section-head .title { border-bottom: 2px solid var(--rule); padding-bottom: 4px; }
.empty { font-style: italic; color: var(--muted); text-align: center; padding: 20px; }

/* One event = one rubric. The whole rubric is the link. */
.rubric { container-type: size; display: block; position: relative; overflow: hidden;
  color: inherit; text-decoration: none; padding: 12px 14px;
  border-right: 1px solid var(--hair); border-bottom: 1px solid var(--hair);
  transition: background .25s, box-shadow .25s, filter .35s, opacity .35s; }
.rubric.dim { filter: blur(2.5px) grayscale(1); opacity: .3; pointer-events: none; }
.rubric:hover, .rubric:focus-visible { background: #fffaf099; outline: none;
  box-shadow: inset 0 0 0 2px var(--rule); }
.r-in { display: flex; flex-direction: column; gap: 8px; height: 100%; }
.plate { flex: none; height: 46cqh; margin: 0; border: 1px solid var(--rule); padding: 3px;
  background: #fffdf6; }
.thumb { display: block; width: 100%; height: 100%; object-fit: cover;
  filter: grayscale(1) sepia(.35) contrast(1.08); transition: filter .4s; }
.rubric:hover .thumb, .rubric:focus-visible .thumb { filter: none; }
.r-text { flex: 1; min-height: 0; overflow: hidden;
  -webkit-mask-image: linear-gradient(#000 calc(100% - 22px), transparent);
  mask-image: linear-gradient(#000 calc(100% - 22px), transparent); }
.kicker { font: 700 .66rem/1.25 var(--serif); letter-spacing: .16em; text-transform: uppercase;
  color: var(--accent); margin-bottom: 4px; }
.headline { font-size: 1.2rem; margin: 0 0 3px; font-weight: 800; }
.deck { color: var(--ink-soft); font-size: .84rem; margin: 0 0 6px; font-style: italic; }
.rubric .deck { white-space: nowrap; overflow: hidden; text-overflow: ellipsis; }
.byline { font-size: .72rem; text-transform: uppercase; letter-spacing: .06em; color: var(--muted);
  border-top: 1px solid var(--hair); border-bottom: 1px solid var(--hair); padding: 3px 0;
  margin: 4px 0 6px; }
.byline b { color: var(--ink); font-weight: 700; }
.lede { margin: 0; text-align: justify; hyphens: auto; }
.rubric .lede { font-size: .9rem; line-height: 1.45; }
.rubric .lede::first-letter { font: 800 2.6em/.8 var(--display); float: left;
  margin: 3px 5px 0 0; }
.gone { display: none; }
.mt { font-size: .7rem; color: var(--muted); font-style: normal; letter-spacing: .04em; }
@container (min-width: 300px) { .headline { font-size: 1.35rem; } }
@container (min-aspect-ratio: 8 / 5) and (min-height: 100px) {
  .r-in { flex-direction: row; gap: 14px; }
  .plate { height: auto; width: 42cqw; }
}
@container (max-height: 210px) and (max-aspect-ratio: 8 / 5) { .plate { display: none; } }
@container (min-width: 520px) and (min-height: 380px) {
  .headline { font-size: 2.3rem; }
  .plate { height: 52cqh; }
  .rubric .lede { font-size: 1.02rem; }
}

/* Space that no event fills */
.filler { display: flex; align-items: center; justify-content: center; text-align: center;
  padding: 14px; overflow: hidden; border-right: 1px solid var(--hair);
  border-bottom: 1px solid var(--hair); }
.ad { border: 3px double var(--rule); padding: 12px 16px; max-width: 100%; }
.ad-head { font: 900 1.25rem/1.1 var(--display); text-transform: uppercase; letter-spacing: .04em; }
.ad-body { font-style: italic; font-size: .86rem; color: var(--ink-soft); margin: 6px 0 0; }
.ad a { display: inline-block; margin-top: 6px; font-size: .85rem; }
.empty.whole { grid-column: 1 / -1; grid-row: 1 / -1; display: flex; align-items: center;
  justify-content: center; margin: 0; }

/* Without JS: one grid per section */
.pool { margin-top: 24px; }
.pool-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(260px, 1fr));
  grid-auto-rows: 360px; border-top: 1px solid var(--rule); }
.paper { display: none; }
.js .pool, .js main > .masthead { display: none; }

/* With JS: pages that fill the screen and turn sideways */
html.js body.home { height: 100vh; height: 100dvh; min-height: 0; overflow: hidden;
  display: flex; flex-direction: column; padding-top: 10px; padding-bottom: 0; max-width: 1480px; }
html.js body.home > main { flex: 1; min-height: 0; display: flex; flex-direction: column; }
html.js body.home > main > footer { display: none; }
.js .paper { display: flex; flex-direction: column; flex: 1; min-height: 0; }
.track { flex: 1; min-height: 0; display: flex; overflow-x: auto; overflow-y: hidden;
  scroll-snap-type: x mandatory; overscroll-behavior-x: contain; scrollbar-width: none; }
.track::-webkit-scrollbar { display: none; }
.sheet { flex: 0 0 100%; min-width: 0; height: 100%; display: flex; flex-direction: column;
  scroll-snap-align: start; scroll-snap-stop: always; padding-top: 8px; overflow: hidden; }
.sheet .grid { flex: 1; min-height: 0; display: grid; border-top: 1px solid var(--rule);
  clip-path: inset(0 1px 1px 0); }
.sheet .section-head { margin: 6px 0 8px; font-size: clamp(1.1rem, 2.4vw, 1.6rem); }
.sheet-folio { display: flex; justify-content: center; font-size: .72rem; letter-spacing: .16em;
  text-transform: uppercase; border-bottom: 3px double var(--rule); padding: 2px 0 5px;
  margin-bottom: 8px; }
.sheet-foot { display: flex; justify-content: space-between; align-items: baseline; gap: 14px;
  font-size: .66rem; line-height: 1.35; color: var(--muted); border-top: 3px double var(--rule);
  padding: 4px 0 6px; }
.sheet-foot .folio-no { white-space: nowrap; text-transform: uppercase; letter-spacing: .14em; }
.sheet .masthead { padding-top: 2px; }
.sheet .masthead h1 { font-size: clamp(1.9rem, 5.2vw, 4rem); margin: 0 0 2px; }
.sheet .motto { margin: 0 0 4px; font-size: .9rem; }
.sheet .dateline { font-size: .7rem; padding: 3px 2px; }
@media (max-height: 780px) { .sheet .motto, .sheet .ear { display: none; } }
.pager { position: relative; display: flex; align-items: center; justify-content: space-between;
  gap: 10px; padding: 6px 0 10px; border-top: 1px solid var(--rule); font-size: .8rem; }
.pager .ghost { background: transparent; color: var(--ink); border: 1px solid var(--rule);
  padding: 4px 10px; }
.pager .ghost:hover { background: var(--ink); color: var(--paper); }
.filter-toggle.on { background: var(--accent); color: var(--paper); border-color: var(--accent); }

/* Filter panel: slides up from the pager */
.filter-panel { position: absolute; left: 0; right: 0; bottom: calc(100% + 6px); z-index: 5;
  background: var(--noise), linear-gradient(var(--paper), var(--paper-2));
  border: 2px solid var(--rule); box-shadow: 0 -12px 30px #0003; padding: 12px 16px 10px;
  transform: translateY(14px); opacity: 0; visibility: hidden;
  transition: transform .25s, opacity .25s, visibility 0s .25s; }
.filter-panel.open { transform: none; opacity: 1; visibility: visible;
  transition: transform .25s, opacity .25s; }
.fp-head { display: flex; justify-content: space-between; align-items: baseline;
  border-bottom: 3px double var(--rule); padding-bottom: 4px; margin-bottom: 10px; }
.fp-head b { font: 800 1.1rem var(--display); text-transform: uppercase; letter-spacing: .06em; }
.fp-row { display: flex; flex-wrap: wrap; gap: 8px; align-items: center; }
.fp-row input[type=search] { flex: 2 1 240px; padding: 6px 8px; background: #fffdf6;
  border: 1px solid var(--rule); }
.fp-row select { flex: 1 1 170px; padding: 6px; }
.fp-result { margin: 10px 0 0; font-size: .82rem; color: var(--ink-soft); }
.fp-result .pages { display: inline-flex; flex-wrap: wrap; gap: 4px; margin-left: 6px; }
.fp-result .pages button { padding: 2px 8px; font-size: .72rem; }
.pager .where { flex: 1; text-transform: uppercase; letter-spacing: .12em; text-align: center; }
.pager .turn:disabled { opacity: .3; cursor: default; background: var(--ink); }
.pager .jumps { display: flex; gap: 6px; }
.pager .jumps button { background: transparent; color: var(--ink); border: 1px solid var(--rule);
  padding: 4px 10px; }
.pager .jumps button[aria-current="true"] { background: var(--ink); color: var(--paper); }
@media (max-width: 640px) {
  .pager .jumps { display: none; }
  .pager .where { font-size: .68rem; letter-spacing: .08em; }
  .sheet-foot .credit { display: -webkit-box; -webkit-line-clamp: 2; -webkit-box-orient: vertical;
    overflow: hidden; }
}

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
.page, .face { background: var(--noise), linear-gradient(var(--paper), var(--paper-2));
  padding: clamp(18px, 3vw, 38px); }
.leaf-r.page, .leaf-l .front { box-shadow: 0 18px 40px #0006; }
.folio { display: flex; justify-content: space-between; gap: 10px; font-size: .7rem;
  letter-spacing: .14em; text-transform: uppercase; border-bottom: 3px double var(--rule);
  padding-bottom: 5px; margin-bottom: 16px; }
.big-head { font-size: clamp(2rem, 4.4vw, 3.4rem); margin: 0 0 8px; font-weight: 900; }
figure.hero { margin: 16px 0; border: 1px solid var(--rule); padding: 6px; background: #fffdf6; }
figure.hero img { display: block; width: 100%; max-height: 460px; object-fit: cover; }
figure.hero figcaption { font-size: .75rem; color: var(--muted); font-style: italic;
  padding-top: 4px; }
.spread .lede { font-size: 1.06rem; }
.spread .lede::first-letter { font: 900 3.6em/.8 var(--display); float: left;
  margin: 6px 8px 0 0; color: var(--accent); }
.box-head { font-size: 1.05rem; text-transform: uppercase; letter-spacing: .14em; margin: 20px 0 8px;
  border-bottom: 1px solid var(--rule); padding-bottom: 3px; }
.glance { display: grid; grid-template-columns: repeat(auto-fit, minmax(140px, 1fr)); gap: 0;
  border: 2px solid var(--rule); margin: 0; }
.glance div { padding: 10px 12px; border-right: 1px solid var(--hair); }
.glance div:last-child { border-right: 0; }
.glance dt { font-size: .66rem; letter-spacing: .18em; text-transform: uppercase; color: var(--muted); }
.glance dd { margin: 2px 0 0; font: 700 1.05rem/1.25 var(--display); }
table { border-collapse: collapse; width: 100%; font-size: .9rem; }
th, td { border-top: 1px solid var(--hair); padding: 7px 6px; vertical-align: top; text-align: left; }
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
  .cover-head { font: 900 clamp(1.6rem, 3vw, 2.4rem)/1.1 var(--display); margin-top: 18px; }
  .cover-cols { flex: 1; margin-top: 18px; background: repeating-linear-gradient(
    to bottom, var(--hair) 0 1px, transparent 1px 9px); mask: linear-gradient(#000, transparent); }
}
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

// Splits the rubrics into pages that fit the screen. Rebuilds on resize.
const PAPER_SCRIPT = `
(function () {
  var paper = document.getElementById("paper");
  if (!paper) return;
  var track = paper.querySelector(".track");
  var where = paper.querySelector(".where");
  var prev = paper.querySelector(".turn.prev");
  var next = paper.querySelector(".turn.next");
  var jumps = [].slice.call(paper.querySelectorAll("[data-jump]"));
  var masthead = document.querySelector(".masthead");
  var panel = document.getElementById("filter-panel");
  var toggle = paper.querySelector(".filter-toggle");
  var fText = document.getElementById("fp-text");
  var fCat = document.getElementById("fp-cat");
  var fArea = document.getElementById("fp-area");
  var fFree = document.getElementById("fp-free");
  var fResult = panel.querySelector(".fp-result");
  var footer = document.querySelector("main > footer");
  var fillTpl = document.getElementById("fillers");
  var ads = fillTpl ? [].slice.call(fillTpl.content.children) : [];
  var reduce = matchMedia("(prefers-reduced-motion: reduce)");
  var pools = [].slice.call(document.querySelectorAll(".pool"));
  var sections = pools.map(function (p) {
    return {
      key: p.dataset.section,
      title: p.dataset.title,
      head: p.querySelector(".section-head"),
      empty: p.querySelector(".empty"),
      items: [].slice.call(p.querySelectorAll(".rubric"))
    };
  });
  pools.forEach(function (p) { p.remove(); });
  var sheets = [];
  var lastSize = "";

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text) n.textContent = text;
    return n;
  }

  function foot(n) {
    var f = el("div", "sheet-foot");
    var c = el("span", "credit");
    c.innerHTML = footer ? footer.innerHTML : "";
    f.append(c, el("span", "folio-no", "Page " + n));
    return f;
  }

  function place(r, lead, right, cols) {
    r.style.gridColumn = "";
    r.style.gridRow = "";
    if (lead === 4) {
      r.style.gridColumn = (right ? cols - 1 : 1) + " / span 2";
      r.style.gridRow = "1 / span 2";
    } else if (lead === 2) {
      r.style.gridColumn = "1 / -1";
    }
  }

  function index() {
    return Math.round(track.scrollLeft / Math.max(1, track.clientWidth));
  }

  function build() {
    var old = sheets[index()];
    var keep = old && old.querySelector(".rubric");
    track.replaceChildren();
    sheets = [];
    var W = track.clientWidth;
    var cols = Math.max(1, Math.min(5, Math.floor(W / 260)));
    var minRow = W < 600 ? 165 : 210;
    var ad = 0;
    sections.forEach(function (sec) {
      var i = 0;
      var first = true;
      do {
        var sheet = el("section", "sheet");
        sheet.dataset.section = sec.key;
        sheet.setAttribute("aria-label", "Page " + (sheets.length + 1));
        if (!sheets.length) {
          sheet.classList.add("front");
          if (masthead) sheet.append(masthead);
        }
        if (first && sec.head) sheet.append(sec.head);
        else sheet.append(el("div", "sheet-folio",
          "Section " + sec.key + " · " + sec.title + " (continued)"));
        var grid = el("div", "grid");
        sheet.append(grid, foot(sheets.length + 1));
        track.append(sheet);
        sheets.push(sheet);
        var rows = Math.max(1, Math.floor(grid.clientHeight / minRow));
        grid.style.gridTemplateColumns = "repeat(" + cols + ", minmax(0, 1fr))";
        grid.style.gridTemplateRows = "repeat(" + rows + ", minmax(0, 1fr))";
        var cells = cols * rows;
        var lead = cols >= 3 && rows >= 2 ? 4 : cols === 2 && rows >= 3 ? 2 : 1;
        var chunk = sec.items.slice(i, i + cells - lead + 1);
        var right = sheets.length % 2 === 0;
        chunk.forEach(function (r, k) {
          place(r, k === 0 ? lead : 1, right, cols);
          grid.append(r);
        });
        if (!chunk.length) {
          var none = sec.empty || el("p", "empty", "No notices in this edition.");
          none.classList.add("whole");
          grid.append(none);
        } else {
          for (var used = chunk.length - 1 + lead; used < cells && ads.length; used++) {
            grid.append(ads[ad++ % ads.length].cloneNode(true));
          }
        }
        i += chunk.length;
        first = false;
      } while (i < sec.items.length);
    });
    var target = keep ? sheets.indexOf(keep.closest(".sheet")) : 0;
    track.scrollLeft = Math.max(0, target) * W;
    applyFilter();
    update();
  }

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
      var i = sheets.indexOf(r.closest(".sheet"));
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

  function update() {
    var i = index();
    var s = sheets[i];
    where.textContent = innerWidth < 640
      ? (i + 1) + " / " + sheets.length
      : "Page " + (i + 1) + " of " + sheets.length + (s ? " · Section " + s.dataset.section : "");
    prev.disabled = i <= 0;
    next.disabled = i >= sheets.length - 1;
    jumps.forEach(function (b) {
      var on = s && b.dataset.jump === s.dataset.section;
      b.setAttribute("aria-current", on ? "true" : "false");
    });
  }

  function go(i) {
    i = Math.max(0, Math.min(sheets.length - 1, i));
    var behavior = reduce.matches ? "auto" : "smooth";
    track.scrollTo({ left: i * track.clientWidth, behavior: behavior });
  }

  window.gazetteShow = function (node) {
    var i = sheets.indexOf(node.closest(".sheet"));
    if (i >= 0) track.scrollLeft = i * track.clientWidth;
  };

  prev.addEventListener("click", function () { go(index() - 1); });
  next.addEventListener("click", function () { go(index() + 1); });
  jumps.forEach(function (b) {
    b.addEventListener("click", function () {
      for (var i = 0; i < sheets.length; i++) {
        if (sheets[i].dataset.section === b.dataset.jump) { go(i); return; }
      }
    });
  });

  var ticking = false;
  track.addEventListener("scroll", function () {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () { ticking = false; update(); });
  });

  // A vertical wheel turns one page. Momentum events after a turn are ignored.
  var lock = 0;
  track.addEventListener("wheel", function (ev) {
    if (ev.ctrlKey || Math.abs(ev.deltaX) > Math.abs(ev.deltaY)) return;
    ev.preventDefault();
    var now = Date.now();
    if (now < lock) { lock = Math.max(lock, now + 120); return; }
    if (Math.abs(ev.deltaY) < 4) return;
    lock = now + 650;
    go(index() + (ev.deltaY > 0 ? 1 : -1));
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
    var i = index();
    if (ev.key === "ArrowRight" || ev.key === "PageDown") go(i + 1);
    else if (ev.key === "ArrowLeft" || ev.key === "PageUp") go(i - 1);
    else if (ev.key === "Home") go(0);
    else if (ev.key === "End") go(sheets.length - 1);
    else return;
    ev.preventDefault();
  });

  function size() {
    return track.clientWidth + "x" + Math.round(track.clientHeight / 40);
  }
  var timer = 0;
  addEventListener("resize", function () {
    clearTimeout(timer);
    timer = setTimeout(function () {
      if (size() === lastSize) return;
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
  var FLIP = "cubic-bezier(.45,.05,.25,1)";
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
    var anims = [
      backdrop.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 500, easing: "ease-out" }),
      g.spread.animate([
        { transform: g.from, opacity: g.fromOpacity, offset: 0 },
        { transform: g.folded, opacity: 1, offset: 0.42 },
        { transform: g.flat, opacity: 1, offset: 1 }
      ], { duration: 1250, easing: EASE })
    ];
    if (g.wide) {
      anims.push(g.leafL.animate(
        [{ transform: "rotateY(180deg)" }, { transform: "rotateY(0deg)" }],
        { duration: 760, delay: 500, easing: FLIP, fill: "backwards" }
      ));
    } else {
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
        { transform: g.flat, opacity: 1, offset: 0 },
        { transform: g.folded, opacity: 1, offset: 0.5 },
        { transform: g.from, opacity: g.fromOpacity, offset: 1 }
      ], { duration: 1150, easing: EASE, fill: "forwards" }));
      if (g.wide) {
        anims.push(g.leafL.animate(
          [{ transform: "rotateY(0deg)" }, { transform: "rotateY(180deg)" }],
          { duration: 600, easing: FLIP, fill: "forwards" }
        ));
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
function image(r: EventRow, cls: string): string {
  const src = safeUrl(r.image_url);
  if (!src) return "";
  return `<img class="${cls}" src="${e(src)}" alt="" loading="lazy" decoding="async"
referrerpolicy="no-referrer" onerror="this.parentNode.classList.add('gone')">`;
}

function hero(r: EventRow): string {
  if (!safeUrl(r.image_url)) return "";
  return `<figure class="hero">${image(r, "")}
<figcaption>Photo: <a href="${e(detailUrl(r.event_id))}" rel="noopener">ja.kyoto.travel</a>
</figcaption></figure>`;
}

function mtMark(r: EventRow): string {
  return r.title_en_source === "mt" ? ' <span class="mt">(MT)</span>' : "";
}

function kicker(r: EventRow): string {
  const category = categoryEn(r.category_ja) ?? r.category_ja;
  const parts = [category, areasLabel(r.areas_ja)].filter(Boolean) as string[];
  return parts.length ? `<div class="kicker">${parts.map(e).join(" · ")}</div>` : "";
}

function rubric(r: EventRow): string {
  const titleEn = r.title_en ? `${e(r.title_en)}${mtMark(r)}` : e(r.title_ja);
  const venue = r.venue_en ?? r.venue_ja;
  const price = priceLabel(r);
  const plate = safeUrl(r.image_url) ? `<figure class="plate">${image(r, "thumb")}</figure>` : "";
  const byline = [
    `<b>${e(formatRange(r.start_date, r.end_date))}</b>`,
    venue ? e(venue) : "",
    price ? e(price) : "",
  ]
    .filter(Boolean)
    .join(" · ");
  const data = `data-cat="${e(r.category_ja ?? "")}" data-areas="${e(r.areas_ja ?? "")}"
data-free="${r.is_free === 1 ? 1 : 0}"`;
  return `<a class="rubric" href="/event/${r.event_id}" data-event="${r.event_id}" ${data}>
<div class="r-in">
${plate}
<div class="r-text">
${kicker(r)}
<h3 class="headline">${titleEn}</h3>
${r.title_en ? `<p class="deck" lang="ja">${e(r.title_ja)}</p>` : ""}
<p class="byline">${byline}</p>
${r.summary_en ? `<p class="lede">${e(r.summary_en)}</p>` : ""}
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

function longDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-US", {
    weekday: "long",
    year: "numeric",
    month: "long",
    day: "numeric",
    timeZone: "UTC",
  });
}

function issueNumber(iso: string): number {
  const d = Date.parse(`${iso}T00:00:00Z`);
  const jan1 = Date.parse(`${iso.slice(0, 4)}-01-01T00:00:00Z`);
  return Number.isNaN(d) ? 1 : Math.floor((d - jan1) / 86_400_000) + 1;
}

// Without JS this is the page layout. With JS the paging script moves the
// rubrics into pages and removes this element.
function section(letter: string, title: string, note: string, rows: EventRow[]): string {
  const rubrics = rows.length
    ? `<div class="pool-grid">\n${rows.map(rubric).join("\n")}\n</div>`
    : '<p class="empty">No notices in this edition.</p>';
  return `<section class="pool" data-section="${letter}" data-title="${e(title)}">
<h2 class="section-head"><span class="tab">Section ${letter}</span>
<span class="title">${e(title)}</span><span class="count">${e(note)}</span></h2>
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

function pager(): string {
  return `<div class="paper" id="paper">
<div class="track"></div>
<div class="pager">
<button type="button" class="turn prev" aria-label="Previous page">◀ Prev</button>
<span class="where" aria-live="polite"></span>
<button type="button" class="ghost filter-toggle" aria-expanded="false"
aria-controls="filter-panel">Filter</button>
<span class="jumps"><button type="button" data-jump="A">A · Opening soon</button>
<button type="button" data-jump="B">B · On now</button></span>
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
function spread(r: EventRow, headingTag: "h1" | "h2"): string {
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
    : '<p class="lede">The particulars of this event are on the facing page.</p>';
  return `<div class="spread">
<div class="leaf leaf-l">
<div class="face front">
<div class="folio"><span>${PAPER_NAME}</span><span>Notice No. ${r.event_id}</span></div>
${kicker(r)}
<${headingTag} class="big-head">${e(title)}${mtMark(r)}</${headingTag}>
${r.title_en ? `<p class="deck" lang="ja">${e(r.title_ja)}</p>` : ""}
${hero(r)}
${lede}
</div>
<div class="face back" aria-hidden="true">
<div class="cover-mast">${PAPER_NAME}</div>
<div class="cover-extra">EXTRA</div>
<div class="cover-head">${e(title)}</div>
<div class="cover-cols"></div>
</div>
</div>
<div class="leaf leaf-r page">
<div class="folio"><span>The particulars</span><span>${e(dates)}</span></div>
${glance ? `<dl class="glance">${glance}</dl>` : ""}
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
  const total = now.length + soon.length;
  const masthead = `<header class="masthead">
<div class="ears">
<div class="ear">Kyoto edition<br>The only city for now</div>
<h1>${PAPER_NAME}</h1>
<div class="ear">${total} notices<br>Price: nothing</div>
</div>
<p class="motto">All the festivals, exhibitions and markets fit to print</p>
<div class="dateline"><span>Vol. ${Number.isNaN(year) ? 1 : year - 2025}, No. ${issueNumber(
    today,
  )}</span><span>${e(longDate(today))} (JST)</span><span>Last sync: ${e(
    lastSync ?? "never",
  )}</span></div>
</header>`;
  const seen = new Set<number>();
  const templates = [...soon, ...now]
    .filter((r) => !seen.has(r.event_id) && seen.add(r.event_id))
    .map(
      (r) =>
        `<template id="ev-${r.event_id}" data-title="${e(r.title_en ?? r.title_ja)}">${spread(
          r,
          "h2",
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
<script>${SCRIPT}</script>`;
  const body = `<script>document.documentElement.classList.add("js")</script>
${masthead}
${section("A", "Opening soon", `next ${soonDays} days · ${soon.length}`, soon)}
${section("B", "On now", `${now.length} running`, now)}
${pager()}`;
  return page("Kyoto events", body, viewer, reader, "home");
}

export function renderEvent(r: EventRow, viewer: Viewer | null = null): string {
  const body = `<div class="standalone">
<a class="back-link" href="/">← Back to the front page</a>
${spread(r, "h1")}
</div>`;
  return page(r.title_en ?? r.title_ja, body, viewer);
}
