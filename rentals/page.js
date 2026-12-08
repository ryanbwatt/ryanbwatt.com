// HTML for /clinton-hill: the password form, and the app shell with its one
// inline script. Not a site page (DECISIONS.md, decision 17): own inline
// styles, in the Brief app's look (warm paper, cards, serif headings), not the
// site's. Nothing here goes in public/.
//
// The browser code is app() below, sent as text with the matcher from
// match.js, so the page filters and scores with exactly the code the email
// uses. app() must not refer to anything outside itself.

import { MATCHER_SOURCE } from "./match.js";
import { esc } from "./gate.js";

// Palette and type copied from brief-game/styles.css; layout after the
// Perplexity "Clinton Hill 2BR Monitor" (stats, tabs, filter card, photo cards).
const STYLE = `
:root {
  --bg: #f6f4ef; --surface: #fff; --text: #1c1b19; --muted: #6b6862; --line: #e2ded5;
  --accent: #1f5f5b; --accent-ink: #fff; --good: #2f6b3a; --good-bg: #e7f0e4; --bad: #9a3324; --bad-bg: #f6e5e1;
  --radius: 12px;
  --serif: "Iowan Old Style", "Charter", "Georgia", serif;
  --sans: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", "Segoe UI", system-ui, sans-serif;
}
@media (prefers-color-scheme: dark) {
  :root {
    --bg: #141413; --surface: #1d1d1b; --text: #ecebe6; --muted: #a19e96; --line: #34332f;
    --accent: #6fb7ad; --accent-ink: #0f1a19; --good: #9ccf9f; --good-bg: #1f2e21; --bad: #f0a493; --bad-bg: #36211c;
  }
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--text); font: 15px/1.5 var(--sans); }
#app { max-width: 1120px; margin: 0 auto; padding: 28px 20px 60px; }
#app.narrow { max-width: 420px; padding-top: 18vh; }
h1, h2, h3 { font-family: var(--serif); font-weight: 600; letter-spacing: -0.01em; margin: 0; }
h1 { font-size: 1.9rem; line-height: 1.15; }
h2 { font-size: 1.3rem; margin: 28px 0 10px; }
h3 { font-size: 1.08rem; line-height: 1.3; }
p { margin: 0 0 12px; }
a { color: var(--accent); }
input, select, button, textarea { font: inherit; color: var(--text); }
input[type=number], input[type=email], input[type=password], select, textarea {
  background: var(--surface); border: 1px solid var(--line); border-radius: 8px; padding: 7px 10px;
}
input[type=number] { width: 76px; }
input[type=checkbox] { accent-color: var(--accent); }
textarea { width: 100%; height: 64px; }
input:focus-visible, select:focus-visible, button:focus-visible, textarea:focus-visible, a:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.btn { border: 0; border-radius: 8px; padding: 8px 16px; background: var(--accent); color: var(--accent-ink); font-weight: 600; cursor: pointer; }
.note, .muted { color: var(--muted); }
.small { font-size: 0.85rem; }
.warn { color: var(--bad); }
.notice { padding: 10px 14px; border-radius: var(--radius); background: var(--bad-bg); color: var(--bad); }
.eyebrow { font-size: 0.72rem; letter-spacing: 0.08em; text-transform: uppercase; color: var(--muted); font-weight: 600; }
.card { background: var(--surface); border: 1px solid var(--line); border-radius: var(--radius); }

.head { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-end; gap: 8px 24px; padding-bottom: 18px; border-bottom: 1px solid var(--line); }
.head p { margin: 4px 0 0; }
.dot { display: inline-block; width: 8px; height: 8px; border-radius: 50%; background: var(--good); margin-right: 6px; }
.dot.stale { background: var(--bad); }

.stats { display: grid; grid-template-columns: repeat(auto-fit, minmax(150px, 1fr)); margin: 20px 0; overflow: hidden; }
.stat { padding: 14px 16px; border-left: 1px solid var(--line); margin-left: -1px; }
.stat b { display: block; font-family: var(--serif); font-size: 1.5rem; line-height: 1.2; margin: 4px 0 2px; }

.tabs { display: flex; gap: 22px; border-bottom: 1px solid var(--line); margin-bottom: 18px; overflow-x: auto; }
.tabs button { background: none; border: 0; border-bottom: 2px solid transparent; padding: 8px 0; color: var(--muted); font-weight: 600; cursor: pointer; white-space: nowrap; }
.tabs button[aria-selected="true"] { color: var(--text); border-color: var(--accent); }
.tabs .count { display: inline-block; min-width: 18px; padding: 0 5px; margin-left: 4px; border-radius: 99px; background: var(--line); font-size: 0.75rem; text-align: center; }

#filters { padding: 18px; display: grid; grid-template-columns: repeat(auto-fit, minmax(180px, 1fr)); gap: 18px 24px; }
fieldset { border: 0; margin: 0; padding: 0; min-width: 0; }
legend { padding: 0; margin-bottom: 8px; }
fieldset.wide { grid-column: 1 / -1; }
.row { display: flex; flex-wrap: wrap; align-items: center; gap: 8px; }
.chip { display: inline-flex; align-items: center; gap: 6px; padding: 5px 12px; border: 1px solid var(--line); border-radius: 99px; background: var(--surface); cursor: pointer; font-size: 0.88rem; white-space: nowrap; }
.chip:has(input:checked) { border-color: var(--accent); color: var(--accent); }
.chip input { margin: 0; }
.actions { grid-column: 1 / -1; display: flex; flex-wrap: wrap; align-items: center; gap: 14px; padding-top: 14px; border-top: 1px solid var(--line); }

#count { margin: 22px 0 12px; }
.grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(300px, 1fr)); gap: 18px; }
.listing { overflow: hidden; display: flex; flex-direction: column; }
.photo { position: relative; aspect-ratio: 4 / 3; background: var(--line); display: flex; align-items: center; justify-content: center; color: var(--muted); font-size: 0.85rem; }
.photo img { position: absolute; inset: 0; width: 100%; height: 100%; object-fit: cover; }
.badge { position: absolute; top: 10px; left: 10px; background: var(--surface); color: var(--text); font-size: 0.78rem; font-weight: 600; padding: 3px 9px; border-radius: 6px; }
.badge.top { left: auto; right: 10px; background: var(--accent); color: var(--accent-ink); }
.body { padding: 14px 16px 16px; display: flex; flex-direction: column; gap: 10px; flex: 1; }
.title { display: flex; justify-content: space-between; gap: 12px; }
.price { text-align: right; white-space: nowrap; }
.price b { font-family: var(--serif); font-size: 1.3rem; display: block; line-height: 1.2; }
.tags { display: flex; flex-wrap: wrap; gap: 6px; }
.tag { font-size: 0.76rem; padding: 2px 8px; border-radius: 6px; border: 1px dashed var(--line); color: var(--muted); }
.tag.good { border: 0; background: var(--good-bg); color: var(--good); }
.tag.bad { border: 0; background: var(--bad-bg); color: var(--bad); }
.tag.mark { border: 1px solid var(--accent); color: var(--accent); }
.quote { font-family: var(--serif); font-size: 0.95rem; margin: 0; }
.foot { margin-top: auto; padding-top: 12px; border-top: 1px solid var(--line); display: flex; flex-wrap: wrap; justify-content: space-between; align-items: center; gap: 8px; font-size: 0.88rem; }
.foot .links { display: flex; flex-wrap: wrap; gap: 4px 12px; }
.foot label { display: inline-flex; gap: 6px; align-items: center; cursor: pointer; }

.scroll { overflow-x: auto; }
table { border-collapse: collapse; width: 100%; font-size: 0.9rem; }
th, td { text-align: left; vertical-align: top; padding: 10px 14px; border-bottom: 1px solid var(--line); }
tr:last-child > * { border-bottom: 0; }
thead th, tbody th { font-weight: 600; white-space: nowrap; }
#subscribe { padding: 18px; max-width: 560px; }
@media (max-width: 640px) {
  #app { padding: 20px 14px 48px; }
  .grid { grid-template-columns: 1fr; }
}
`;

function shell(title, body, narrow = false) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#f6f4ef" media="(prefers-color-scheme: light)">
<meta name="theme-color" content="#141413" media="(prefers-color-scheme: dark)">
<title>${esc(title)}</title>
<style>${STYLE}</style>
</head>
<body>
<div id="app"${narrow ? ' class="narrow"' : ""}>
${body}
</div>
</body>
</html>`;
}

export function renderGate(message = "") {
  return shell(
    "Clinton Hill",
    `<h1>Clinton Hill rentals</h1>
<p class="muted">Enter the password.</p>
${message ? `<p class="notice">${esc(message)}</p>` : ""}
<form method="post" action="/clinton-hill" class="row">
<input type="password" name="password" autocomplete="current-password" autofocus aria-label="Password">
<button type="submit" class="btn">Enter</button>
</form>`,
    true,
  );
}

export function renderMessage(title, text, status = "") {
  return shell(title, `<h1>Clinton Hill rentals</h1><p${status ? ` class="${esc(status)}"` : ""}>${esc(text)}</p><p><a href="/clinton-hill">Back to listings</a></p>`, true);
}

export function renderNotConfigured(missing) {
  return shell("Clinton Hill", `<h1>Clinton Hill rentals</h1><p>Not set up yet. Missing: ${esc(missing.join(", "))}.</p>`, true);
}

const chip = (id, text) => `<label class="chip"><input type="checkbox" id="${id}"> ${text}</label>`;

const BODY = `<header class="head">
<div><h1>Clinton Hill rentals</h1><p class="muted" id="sub">StreetEasy, Zillow, Craigslist, RentHop, Corcoran</p></div>
<p class="small muted" id="footer">Loading…</p>
</header>
<p id="stale" class="notice" hidden></p>

<div class="card stats" id="stats"></div>

<nav class="tabs" role="tablist">
<button type="button" role="tab" data-tab="listings" aria-selected="true">Listings</button>
<button type="button" role="tab" data-tab="compare" aria-selected="false">Compare <span class="count" id="n-compare">0</span></button>
<button type="button" role="tab" data-tab="offmarket" aria-selected="false">Off market <span class="count" id="n-off">0</span></button>
<button type="button" role="tab" data-tab="email" aria-selected="false">Email</button>
</nav>

<section data-panel="listings">
<form id="filters" class="card">
<fieldset><legend class="eyebrow">Beds</legend>
<select id="f-beds"><option value="1">1+</option><option value="2">2+</option><option value="3">3+</option><option value="4">4+</option></select>
</fieldset>
<fieldset><legend class="eyebrow">Show rents</legend>
<div class="row"><input type="number" id="f-show-lo" step="100" aria-label="Lowest rent shown"> – <input type="number" id="f-show-hi" step="100" aria-label="Highest rent shown"></div>
</fieldset>
<fieldset><legend class="eyebrow">Target rent</legend>
<div class="row"><input type="number" id="f-target-lo" step="100" aria-label="Target rent from"> – <input type="number" id="f-target-hi" step="100" aria-label="Target rent to"></div>
</fieldset>
<fieldset><legend class="eyebrow">Dogs</legend>
<select id="f-dogs"><option value="yes_or_unknown">Allowed or not stated</option><option value="yes">Allowed</option><option value="any">Any</option></select>
</fieldset>
<fieldset><legend class="eyebrow">Laundry</legend>
<select id="f-laundry"><option value="any">Any</option><option value="in_unit_or_building">In unit or building</option><option value="in_unit">In unit</option></select>
</fieldset>
<fieldset class="wide"><legend class="eyebrow">Building</legend>
<div class="row">${chip("f-type-brownstone", "Brownstone")}${chip("f-type-walkup", "Walk-up")}${chip("f-type-elevator", "Elevator")}${chip("f-type-new_dev", "New development")}${chip("f-type-unknown", "Unknown")}</div>
</fieldset>
<fieldset class="wide"><legend class="eyebrow">Exclude</legend>
<div class="row">${chip("f-ex-new_dev", "New development")}${chip("f-ex-basement", "Basement")}${chip("f-ex-park_ave", "Park Ave")}${chip("f-myrtle", "North of Myrtle or unknown")}</div>
</fieldset>
<fieldset class="wide"><legend class="eyebrow">Near</legend>
<div class="row"><input type="number" id="f-miles" step="0.1" min="0.1" max="5" aria-label="Miles"> <span class="muted">miles of one of these (name, lat, lng per line)</span></div>
<textarea id="f-anchors" aria-label="Anchors" style="margin-top: 8px;"></textarea>
</fieldset>
<div class="actions"><button type="button" class="btn" id="save">Save as default</button> <a href="#" id="reset">Reset to default</a> <span id="saved" class="note"></span></div>
</form>

<p id="count"><b>Loading…</b></p>
<div class="grid" id="grid"></div>
</section>

<section data-panel="compare" hidden><div id="compare"></div></section>

<section data-panel="offmarket" hidden><div class="card scroll"><table id="offtable"></table></div></section>

<section data-panel="email" hidden>
<form id="subscribe" class="card">
<h3>New matches by email</h3>
<p class="muted">One email in the morning, only when something new matches the saved defaults.</p>
<div class="row"><input type="email" id="email" required aria-label="Email" placeholder="you@example.com"> <button type="submit" class="btn">Subscribe</button></div>
<p id="subnote" class="note" style="margin: 8px 0 0;"></p>
</form>
</section>
<noscript><p>This page needs JavaScript.</p></noscript>`;

export function renderApp() {
  // Wrangler's bundler (keepNames) wraps functions in __name(fn, "name"); the
  // helper exists in the Worker but not in the browser, so .toString()'d code
  // that hits it throws and the page sticks on "Loading…". Define a no-op.
  const script = `var __name = (f) => f;\nconst M = ${MATCHER_SOURCE};\n(${app.toString()})(M);`;
  return shell("Clinton Hill", `${BODY}\n<script>\n${script}\n</script>`);
}

// ---------------------------------------------------------------------------
// Browser code. Runs on the page only; never called on the server.

function app(M) {
  const $ = (id) => document.getElementById(id);
  const h = (v) =>
    String(v ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const money = (n) => (typeof n === "number" ? "$" + n.toLocaleString("en-US") : "?");
  const SITE_NAMES = { streeteasy: "StreetEasy", zillow: "Zillow", craigslist: "Craigslist", renthop: "RentHop", corcoran: "Corcoran" };
  const siteName = (s) => SITE_NAMES[s] || s;
  const TYPES = ["brownstone", "walkup", "elevator", "new_dev", "unknown"];
  const EXCLUDES = ["new_dev", "basement", "park_ave"];
  const label = (l) => {
    const unit = String(l.unit || "").replace(/^#/, "");
    return unit ? l.address + " #" + unit : l.address;
  };
  const tel = (p) => "tel:" + String(p || "").replace(/[^\d+]/g, "");
  const quote = (s) => (s ? "“" + s.slice(0, 80) + (s.length > 80 ? "…" : "") + "”" : "");
  const tag = (text, kind) => '<span class="tag' + (kind ? " " + kind : "") + '">' + h(text) + "</span>";

  let data = null;
  let defaults = null;
  let criteria = null;
  const picked = new Set();

  function fillForm(c) {
    $("f-beds").value = String(Math.min(4, Math.max(1, c.beds_min)));
    $("f-show-lo").value = c.price_show[0];
    $("f-show-hi").value = c.price_show[1];
    $("f-target-lo").value = c.price_target[0];
    $("f-target-hi").value = c.price_target[1];
    for (const t of TYPES) $("f-type-" + t).checked = c.building_types.includes(t);
    for (const e of EXCLUDES) $("f-ex-" + e).checked = c.exclude.includes(e);
    $("f-myrtle").checked = c.require_south_of_myrtle;
    $("f-dogs").value = c.dogs;
    $("f-laundry").value = c.laundry;
    $("f-miles").value = c.max_anchor_miles;
    $("f-anchors").value = c.anchors.map((a) => a.name + ", " + a.lat + ", " + a.lng).join("\n");
  }

  function readForm() {
    const anchors = $("f-anchors")
      .value.split("\n")
      .map((line) => line.split(","))
      .filter((p) => p.length >= 3)
      .map((p) => ({ name: p.slice(0, -2).join(",").trim(), lat: Number(p[p.length - 2]), lng: Number(p[p.length - 1]) }));
    return M.cleanCriteria({
      beds_min: Number($("f-beds").value),
      price_show: [Number($("f-show-lo").value), Number($("f-show-hi").value)],
      price_target: [Number($("f-target-lo").value), Number($("f-target-hi").value)],
      building_types: TYPES.filter((t) => $("f-type-" + t).checked),
      exclude: EXCLUDES.filter((e) => $("f-ex-" + e).checked),
      require_south_of_myrtle: $("f-myrtle").checked,
      dogs: $("f-dogs").value,
      laundry: $("f-laundry").value,
      anchors,
      max_anchor_miles: Number($("f-miles").value),
    });
  }

  function priceDrop(l) {
    const hist = l.price_history || [];
    if (hist.length < 2) return null;
    const prev = hist[hist.length - 2].price;
    const last = hist[hist.length - 1].price;
    return last < prev ? prev : null;
  }

  function rentCell(l) {
    let s = money(l.price);
    if (typeof l.net_effective === "number" && l.net_effective !== l.price) s += "<br>net " + money(l.net_effective);
    const drop = priceDrop(l);
    if (drop) s += "<br>down from " + money(drop);
    return s;
  }

  function contactLinks(l) {
    const out = [];
    if (l.contact_phone) out.push('<a href="' + h(tel(l.contact_phone)) + '">Call' + (l.contact_name ? " " + h(l.contact_name) : "") + "</a>");
    if (l.contact_email) {
      const subject = "Inquiry: " + label(l);
      out.push('<a href="mailto:' + h(l.contact_email) + "?subject=" + h(encodeURIComponent(subject)) + '">Email</a>');
    }
    return out;
  }

  function sourceLinks(l) {
    return (l.sources || []).map((s) => '<a href="' + h(s.url) + '" target="_blank" rel="noopener">' + h(siteName(s.site)) + "</a>");
  }

  function day(iso) {
    if (!iso) return "";
    return new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", month: "short", day: "numeric" }).format(new Date(iso));
  }

  function scored() {
    return data.listings
      .filter((l) => M.matches(l, criteria))
      .map((l) => ({ l, s: M.score(l, criteria) }))
      .sort((a, b) => b.s - a.s || (a.l.price || 1e9) - (b.l.price || 1e9));
  }

  function median(nums) {
    const a = nums.filter((n) => typeof n === "number").sort((x, y) => x - y);
    if (!a.length) return null;
    const m = Math.floor(a.length / 2);
    return a.length % 2 ? a[m] : Math.round((a[m - 1] + a[m]) / 2);
  }

  function featureTags(l) {
    const out = [];
    if (l.dogs === "yes") out.push(tag("Dogs allowed", "good"));
    else if (l.dogs === "no") out.push(tag("No dogs", "bad"));
    else out.push(tag("Dogs not stated"));
    if (l.laundry === "in_unit") out.push(tag("Laundry in unit", "good"));
    else if (l.laundry === "building") out.push(tag("Laundry in building", "good"));
    else if (l.laundry === "none") out.push(tag("No laundry", "bad"));
    else out.push(tag("Laundry not stated"));
    if (l.broker_fee) out.push(tag(l.broker_fee.length > 40 ? l.broker_fee.slice(0, 40) + "…" : l.broker_fee, /no fee|no broker/i.test(l.broker_fee) ? "good" : ""));
    if (l.outdoor) out.push(tag("Outdoor space", "good"));
    return out.join("");
  }

  function card(l, s, i, latest) {
    const marks = [];
    if (latest && l.first_seen === latest) marks.push(tag("New", "mark"));
    if (priceDrop(l)) marks.push(tag("Price drop", "mark"));
    const type = M.TYPE_LABEL[l.building_type] || "Unknown building";
    const photo = l.photo_url
      ? '<img src="' + h(l.photo_url) + '" alt="" loading="lazy" referrerpolicy="no-referrer">'
      : "No photo";
    const facts = [
      l.beds !== null && l.beds !== undefined ? l.beds + " bd" : "",
      l.baths ? l.baths + " ba" : "",
      l.sqft ? l.sqft + " ft²" : "",
      M.floorLabel(l),
      l.year_built ? "Built " + l.year_built : "",
    ].filter(Boolean);
    const evidence = [l.light && "Light: " + quote(l.light), l.ceilings && "Ceilings: " + quote(l.ceilings)].filter(Boolean);
    const near = M.nearestAnchor(l, criteria);
    const net = typeof l.net_effective === "number" && l.net_effective !== l.price ? money(l.net_effective) + " net" : "";
    const drop = priceDrop(l);
    return (
      '<article class="card listing">' +
      '<div class="photo">' + photo + '<span class="badge">' + h(type) + "</span>" + (i === 0 ? '<span class="badge top">Top match</span>' : "") + "</div>" +
      '<div class="body">' +
      '<div class="title"><div><h3>' + h(label(l)) + "</h3>" +
      '<div class="small muted">' + h(facts.join(" · ")) + "</div></div>" +
      '<div class="price"><b>' + money(l.price) + "</b>" +
      '<span class="small muted">' + [net, drop ? "was " + money(drop) : ""].filter(Boolean).map(h).join("<br>") + "</span></div></div>" +
      (marks.length ? '<div class="tags">' + marks.join("") + "</div>" : "") +
      '<div class="tags">' + featureTags(l) + "</div>" +
      evidence.map((e) => '<p class="quote">' + h(e) + "</p>").join("") +
      '<div class="small muted">Score ' + s + " · first seen " + h(day(l.first_seen)) + (near ? " · " + h(near.miles.toFixed(2) + " mi to " + near.name) : "") + "</div>" +
      '<div class="foot"><span class="links">' + sourceLinks(l).concat(contactLinks(l)).join("") + "</span>" +
      '<label><input type="checkbox" data-id="' + h(l.id) + '"' + (picked.has(l.id) ? " checked" : "") + ' aria-label="Compare ' + h(label(l)) + '"> Compare</label></div>' +
      "</div></article>"
    );
  }

  function render() {
    const rows = scored();
    const latest = data.run && data.run.id;
    const [lo, hi] = criteria.price_target;
    const inTarget = rows.filter(({ l }) => typeof l.price === "number" && l.price >= lo && l.price <= hi).length;
    const med = median(rows.map(({ l }) => (typeof l.net_effective === "number" ? l.net_effective : l.price)));
    const fresh = latest ? rows.filter(({ l }) => l.first_seen === latest).length : 0;
    const stat = (title, value, note) => '<div class="stat"><span class="eyebrow">' + h(title) + "</span><b>" + h(value) + '</b><span class="small muted">' + h(note) + "</span></div>";
    $("stats").innerHTML =
      stat("Matches", rows.length, "of " + data.listings.length + " tracked") +
      stat("In target", inTarget, money(lo) + "–" + money(hi)) +
      stat("Median rent", med === null ? "—" : money(med), "net effective, matches") +
      stat("New today", fresh, "since the last run") +
      stat("Off market", (data.off_market || []).length, "last 60 days");
    $("sub").textContent = criteria.beds_min + "+ bedrooms · " + money(lo) + "–" + money(hi) + " target · StreetEasy, Zillow, Craigslist, RentHop, Corcoran";
    $("count").innerHTML = "<b>" + rows.length + " match" + (rows.length === 1 ? "" : "es") + '</b> <span class="muted">· best first</span>';
    $("grid").innerHTML = rows.length
      ? rows.map(({ l, s }, i) => card(l, s, i, latest)).join("")
      : '<p class="muted">Nothing matches these filters.</p>';
    renderCompare();
  }

  function renderCompare() {
    const list = data.listings.filter((l) => picked.has(l.id));
    $("n-compare").textContent = list.length;
    if (list.length < 2) {
      $("compare").innerHTML =
        '<p class="muted">' + (list.length ? "Tick one or two more listings to compare." : "Tick Compare on two or three listings to see them side by side.") + "</p>";
      return;
    }
    const fields = [
      ["Score", (l) => M.score(l, criteria)],
      ["Rent", (l) => rentCell(l)],
      ["Beds, baths", (l) => h((l.beds ?? "?") + " bd, " + (l.baths ?? "?") + " ba")],
      ["Size", (l) => h(l.sqft ? l.sqft + " sq ft" : "")],
      ["Type", (l) => h(M.TYPE_LABEL[l.building_type] || "Unknown")],
      ["Floor", (l) => h(M.floorLabel(l))],
      ["Light", (l) => h(quote(l.light))],
      ["Ceilings", (l) => h(quote(l.ceilings))],
      ["Laundry", (l) => h(String(l.laundry || "unknown").replace("_", " "))],
      ["Dogs", (l) => h(l.dogs)],
      ["Fee", (l) => h(l.broker_fee || "")],
      ["Outdoor", (l) => h(l.outdoor || "")],
      ["Nearest", (l) => {
        const n = M.nearestAnchor(l, criteria);
        return n ? h(n.miles.toFixed(2) + " mi to " + n.name) : "";
      }],
      ["Unverified", (l) => h(M.unverified(l).join(", "))],
      ["Contact", (l) => [l.contact_name ? h(l.contact_name) : ""].concat(contactLinks(l), sourceLinks(l)).filter(Boolean).join("<br>")],
    ];
    const head = "<thead><tr><th></th>" + list.map((l) => "<th>" + h(label(l)) + "</th>").join("") + "</tr></thead>";
    const body = "<tbody>" + fields.map(([name, f]) => "<tr><th>" + h(name) + "</th>" + list.map((l) => "<td>" + f(l) + "</td>").join("") + "</tr>").join("") + "</tbody>";
    $("compare").innerHTML = '<div class="card scroll"><table>' + head + body + "</table></div>";
  }

  function renderOff() {
    const off = data.off_market || [];
    $("n-off").textContent = off.length;
    $("offtable").innerHTML = off.length
      ? "<thead><tr><th>Listing</th><th>Last rent</th><th>Off market</th><th>Sources</th></tr></thead><tbody>" +
        off
          .map((l) => "<tr><td>" + h(label(l)) + "</td><td>" + money(l.price) + "</td><td>" + h(day(l.off_market_at)) + "</td><td>" + sourceLinks(l).join(" · ") + "</td></tr>")
          .join("") +
        "</tbody>"
      : '<tbody><tr><td class="muted">None in the last 60 days.</td></tr></tbody>';
  }

  function renderFooter() {
    const run = data.run;
    const now = new Date(data.now);
    if (!run) {
      $("footer").innerHTML = '<span class="dot stale"></span>No runs yet.';
      $("stale").hidden = false;
      $("stale").textContent = "No listings have been collected yet.";
      return;
    }
    const at = new Date(run.id);
    const opts = { timeZone: "America/New_York" };
    const time = new Intl.DateTimeFormat("en-US", { ...opts, hour: "numeric", minute: "2-digit" }).format(at);
    const dayKey = (d) => new Intl.DateTimeFormat("en-CA", { ...opts, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
    const yesterday = new Date(now.getTime() - 86400000);
    const when =
      dayKey(at) === dayKey(now) ? "today" : dayKey(at) === dayKey(yesterday) ? "yesterday" : "on " + day(run.id);
    const sources = (run.sources || []).map((s) => siteName(s.site) + " " + (s.ok ? "ok" : "failed")).join(", ");
    const hours = (now - at) / 3600000;
    const failed = (run.sources || []).some((s) => !s.ok);
    $("footer").innerHTML =
      '<span class="dot' + (hours > 26 || failed ? " stale" : "") + '"></span>Updated ' + h(time) + " ET " + h(when) +
      (sources ? '<br><span title="' + h(sources) + '">' + h(sources) + "</span>" : "");
    if (hours > 26) {
      $("stale").hidden = false;
      $("stale").textContent = "The last update was " + Math.round(hours) + " hours ago. The daily run may have failed.";
    }
  }

  async function load() {
    const res = await fetch("/clinton-hill/api/listings", { credentials: "same-origin" });
    if (res.status === 401) return location.reload();
    if (!res.ok) {
      $("count").textContent = "Could not load listings (" + res.status + ").";
      return;
    }
    data = await res.json();
    defaults = M.cleanCriteria(data.defaults);
    criteria = defaults;
    fillForm(criteria);
    render();
    renderOff();
    renderFooter();
  }

  for (const tab of document.querySelectorAll("[data-tab]")) {
    tab.addEventListener("click", () => {
      for (const t of document.querySelectorAll("[data-tab]")) t.setAttribute("aria-selected", String(t === tab));
      for (const p of document.querySelectorAll("[data-panel]")) p.hidden = p.dataset.panel !== tab.dataset.tab;
    });
  }

  $("filters").addEventListener("input", () => {
    if (!data) return;
    criteria = readForm();
    render();
  });

  $("grid").addEventListener("change", (e) => {
    const id = e.target.dataset && e.target.dataset.id;
    if (!id) return;
    if (e.target.checked && picked.size >= 3) {
      e.target.checked = false;
      $("count").innerHTML = '<b>Three at a time.</b> <span class="muted">Untick one to compare another.</span>';
      return;
    }
    if (e.target.checked) picked.add(id);
    else picked.delete(id);
    renderCompare();
  });

  $("reset").addEventListener("click", (e) => {
    e.preventDefault();
    if (!defaults) return;
    criteria = defaults;
    fillForm(criteria);
    render();
    $("saved").textContent = "";
  });

  $("save").addEventListener("click", async () => {
    if (!data) return;
    if (!window.confirm("This changes the default for everyone and for the morning email")) return;
    const res = await fetch("/clinton-hill/api/defaults", {
      method: "PUT",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(readForm()),
    });
    if (!res.ok) {
      $("saved").textContent = "Not saved (" + res.status + ").";
      return;
    }
    defaults = M.cleanCriteria((await res.json()).defaults);
    criteria = defaults;
    fillForm(criteria);
    render();
    $("saved").textContent = "Saved.";
  });

  $("subscribe").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("subnote").textContent = "Sending…";
    const res = await fetch("/clinton-hill/api/subscribe", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ email: $("email").value }),
    });
    const body = await res.json().catch(() => ({}));
    $("subnote").textContent = body.message || body.error || "Failed (" + res.status + ").";
  });

  load();
}
