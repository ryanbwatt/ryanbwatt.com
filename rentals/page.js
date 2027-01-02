// HTML for /clinton-hill: the app shell with its one
// inline script. Not a site page (DECISIONS.md, decision 17): own inline
// styles, in the Brief app's palette with the site's restraint. Nothing here
// goes in public/.
//
// The browser code is app() below, sent as text with the matcher from
// match.js, so the page filters and scores with exactly the code the email
// uses. app() must not refer to anything outside itself.

import { MATCHER_SOURCE } from "./match.js";
import { esc } from "./gate.js";

// Palette from brief-game/styles.css, set with the site's restraint: one
// type size (15px; the title is the only other), no capitals labels, no chips,
// no stat boxes. Listings are a list, not a card grid, so they come first on
// a phone.
const STYLE = `
:root {
  --bg: #f6f4ef; --surface: #fff; --text: #1c1b19; --muted: #6b6862; --line: #e2ded5;
  --accent: #1f5f5b; --accent-ink: #fff; --bad: #9a3324;
  --serif: "Iowan Old Style", "Charter", "Georgia", serif;
  --sans: -apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", "Segoe UI", system-ui, sans-serif;
}
@media (prefers-color-scheme: dark) {
  :root { --bg: #141413; --surface: #1d1d1b; --text: #ecebe6; --muted: #a19e96; --line: #34332f; --accent: #6fb7ad; --accent-ink: #0f1a19; --bad: #f0a493; }
}
* { box-sizing: border-box; }
body { margin: 0; background: var(--bg); color: var(--text); font: 15px/1.5 var(--sans); }
#app { max-width: 760px; margin: 0 auto; padding: 32px 20px 64px; }
#app.narrow { max-width: 420px; padding-top: 18vh; }
h1 { font: 600 22px/1.2 var(--serif); margin: 0 0 4px; }
h2, h3 { font-size: 15px; margin: 0; }
h2 { margin: 28px 0 4px; }
p { margin: 0 0 12px; }
a { color: var(--accent); }
input, select, button, textarea { font: inherit; color: var(--text); }
input[type=number], input[type=email], input[type=tel], input[type=text], select, textarea {
  background: var(--surface); border: 1px solid var(--line); border-radius: 6px; padding: 6px 9px;
}
input[type=number] { width: 84px; }
input[type=checkbox] { accent-color: var(--accent); margin: 0 4px 0 0; }
textarea { width: 100%; height: 60px; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }
.btn { border: 1px solid var(--accent); border-radius: 6px; padding: 6px 14px; background: var(--accent); color: var(--accent-ink); font-weight: 600; cursor: pointer; }
.btn.plain { background: none; color: var(--accent); }
.btn[disabled] { opacity: 0.6; cursor: default; }
.muted, .note { color: var(--muted); }
.warn, .notice { color: var(--bad); }
.row { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 14px; }

#summary { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: flex-start; gap: 8px 16px; margin: 12px 0 0; padding-bottom: 14px; border-bottom: 1px solid var(--line); }
#summary p { margin: 0; flex: 1 1 360px; }
#refreshed { margin: 8px 0 0; }
#refreshed:empty { display: none; }
.dot { display: inline-block; width: 7px; height: 7px; border-radius: 50%; background: var(--accent); margin-right: 6px; vertical-align: 1px; }
.dot.stale { background: var(--bad); }

nav.views { display: flex; flex-wrap: wrap; gap: 4px 18px; margin: 12px 0 4px; }
nav.views button { background: none; border: 0; padding: 0; color: var(--accent); text-decoration: underline; cursor: pointer; }
nav.views button[aria-selected="true"] { color: var(--text); text-decoration: none; font-weight: 600; }

details#filtersbox { margin: 8px 0 0; }
details#filtersbox summary { color: var(--accent); cursor: pointer; text-decoration: underline; width: max-content; }
#filters { margin-top: 12px; padding: 16px; background: var(--surface); border: 1px solid var(--line); border-radius: 8px; display: grid; gap: 14px; }
fieldset { border: 0; margin: 0; padding: 0; min-width: 0; }
legend { padding: 0; margin-bottom: 4px; font-weight: 600; }
#filters label { white-space: nowrap; cursor: pointer; }
.actions { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 16px; padding-top: 12px; border-top: 1px solid var(--line); }

.group { margin: 26px 0 0; padding-bottom: 6px; border-bottom: 1px solid var(--line); font-weight: 600; }
.group span { font-weight: 400; color: var(--muted); }
.item { display: flex; gap: 14px; padding: 16px 0; border-bottom: 1px solid var(--line); }
.thumb { flex: 0 0 112px; width: 112px; height: 84px; border-radius: 6px; background: var(--line); overflow: hidden; }
.thumb img { width: 112px; height: 84px; object-fit: cover; display: block; }
.text { flex: 1; min-width: 0; }
.text p { margin: 2px 0 0; }
.links { display: flex; flex-wrap: wrap; align-items: center; gap: 4px 16px; margin-top: 8px; }
.call { font-weight: 600; }
.links label { cursor: pointer; color: var(--muted); }
.addphone { display: none; flex-wrap: wrap; gap: 6px; margin-top: 8px; }
.addphone.open { display: flex; }
.addphone input[type=tel] { width: 150px; }
.addphone input[type=text] { width: 150px; }

.scroll { overflow-x: auto; }
table { border-collapse: collapse; width: 100%; }
th, td { text-align: left; vertical-align: top; padding: 8px 12px 8px 0; border-bottom: 1px solid var(--line); }
th { font-weight: 600; white-space: nowrap; }
#subscribe { max-width: 520px; margin-top: 16px; }
@media (max-width: 560px) {
  #app { padding: 22px 16px 48px; }
  .thumb, .thumb img { flex-basis: 84px; width: 84px; height: 64px; }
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

export function renderMessage(title, text, status = "") {
  return shell(title, `<h1>Clinton Hill rentals</h1><p${status ? ` class="${esc(status)}"` : ""}>${esc(text)}</p><p><a href="/clinton-hill">Back to listings</a></p>`, true);
}

export function renderNotConfigured(missing) {
  return shell("Clinton Hill", `<h1>Clinton Hill rentals</h1><p>Not set up yet. Missing: ${esc(missing.join(", "))}.</p>`, true);
}

const box = (id, text) => `<label><input type="checkbox" id="${id}">${text}</label>`;

const BODY = `<h1>Clinton Hill rentals</h1>
<div id="summary">
<p id="line">Loading…</p>
<button type="button" class="btn plain" id="refresh">Refresh</button>
</div>
<p id="refreshed" class="muted" role="status"></p>
<p id="stale" class="warn" hidden></p>

<nav class="views" role="tablist">
<button type="button" role="tab" data-tab="listings" aria-selected="true">Listings</button>
<button type="button" role="tab" data-tab="compare" aria-selected="false">Compare (<span id="n-compare">0</span>)</button>
<button type="button" role="tab" data-tab="offmarket" aria-selected="false">Off market (<span id="n-off">0</span>)</button>
<button type="button" role="tab" data-tab="email" aria-selected="false">Email</button>
</nav>

<section data-panel="listings">
<details id="filtersbox"><summary>Change filters</summary>
<form id="filters">
<div class="row">
<fieldset><legend>Beds</legend>
<select id="f-beds"><option value="1">1+</option><option value="2">2+</option><option value="3">3+</option><option value="4">4+</option></select>
</fieldset>
<fieldset><legend>Show rents</legend>
<input type="number" id="f-show-lo" step="100" aria-label="Lowest rent shown"> – <input type="number" id="f-show-hi" step="100" aria-label="Highest rent shown">
</fieldset>
<fieldset><legend>Budget</legend>
<input type="number" id="f-target-lo" step="100" aria-label="Budget from"> – <input type="number" id="f-target-hi" step="100" aria-label="Budget to">
</fieldset>
</div>
<div class="row">
<fieldset><legend>Dogs</legend>
<select id="f-dogs"><option value="yes_or_unknown">Allowed or not stated</option><option value="yes">Allowed</option><option value="any">Any</option></select>
</fieldset>
<fieldset><legend>Laundry</legend>
<select id="f-laundry"><option value="any">Any</option><option value="in_unit_or_building">In unit or building</option><option value="in_unit">In unit</option></select>
</fieldset>
</div>
<fieldset><legend>Building</legend>
<div class="row">${box("f-type-brownstone", "Brownstone")}${box("f-type-walkup", "Walk-up")}${box("f-type-elevator", "Elevator")}${box("f-type-new_dev", "New development")}${box("f-type-unknown", "Unknown")}</div>
</fieldset>
<fieldset><legend>Leave out</legend>
<div class="row">${box("f-ex-new_dev", "New development")}${box("f-ex-basement", "Basement")}${box("f-ex-park_ave", "Park Ave")}${box("f-myrtle", "North of Myrtle or unknown")}</div>
</fieldset>
<fieldset><legend>Near</legend>
<div class="row"><span>Within <input type="number" id="f-miles" step="0.1" min="0.1" max="5" aria-label="Miles"> miles of one of these</span></div>
<textarea id="f-anchors" aria-label="Places, one per line: name, lat, lng" style="margin-top: 6px;"></textarea>
<p class="muted" style="margin: 2px 0 0;">One per line: name, lat, lng.</p>
</fieldset>
<div class="actions"><button type="button" class="btn" id="save">Use these filters</button> <a href="#" id="reset">Back to saved filters</a> <span id="saved" class="note"></span></div>
<p class="muted" style="margin: 0;">Saved filters are what everyone sees here and what the morning email uses.</p>
</form>
</details>

<div id="list"></div>
</section>

<section data-panel="compare" hidden><div id="compare"></div></section>

<section data-panel="offmarket" hidden><div class="scroll"><table id="offtable"></table></div></section>

<section data-panel="email" hidden>
<form id="subscribe">
<p>One email in the morning, only when something new matches the saved filters.</p>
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
  const GROUPS = ["2 bedrooms", "3 bedrooms", "4+ bedrooms", "Other"];
  const label = (l) => {
    const unit = String(l.unit || "").replace(/^#/, "");
    return unit ? l.address + " #" + unit : l.address;
  };
  const tel = (p) => "tel:" + String(p || "").replace(/[^\d+]/g, "");
  const quote = (s) => (s ? "“" + s.slice(0, 80) + (s.length > 80 ? "…" : "") + "”" : "");

  let data = null;
  let defaults = null;
  let criteria = null;
  let checkedAt = null;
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
    if (l.contact_phone) {
      out.push('<a class="call" href="' + h(tel(l.contact_phone)) + '">Call ' + h(l.contact_name || "agent") + " " + h(l.contact_phone) + "</a>");
    }
    if (l.contact_email) {
      const subject = "Inquiry: " + label(l);
      out.push('<a href="mailto:' + h(l.contact_email) + "?subject=" + h(encodeURIComponent(subject)) + '">Email agent</a>');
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

  // 2 bedrooms first, then 3, then the rest; best score first inside each.
  function scored() {
    return data.listings
      .filter((l) => M.matches(l, criteria))
      .map((l) => ({ l, s: M.score(l, criteria) }))
      .sort((a, b) => M.bedRank(a.l) - M.bedRank(b.l) || b.s - a.s || (a.l.price || 1e9) - (b.l.price || 1e9));
  }

  function details(l) {
    const out = [];
    if (l.dogs === "yes") out.push("dogs allowed");
    else if (l.dogs === "no") out.push("no dogs");
    else out.push("dogs not stated");
    if (l.laundry === "in_unit") out.push("laundry in unit");
    else if (l.laundry === "building") out.push("laundry in building");
    else if (l.laundry === "none") out.push("no laundry");
    else out.push("laundry not stated");
    if (l.broker_fee) out.push(l.broker_fee.length > 40 ? l.broker_fee.slice(0, 40) + "…" : l.broker_fee);
    if (l.outdoor) out.push("outdoor space");
    return out.join(", ");
  }

  function item(l, s, latest) {
    const marks = [];
    if (latest && l.first_seen === latest) marks.push("New");
    const drop = priceDrop(l);
    if (drop) marks.push("Was " + money(drop));
    const type = M.TYPE_LABEL[l.building_type] || "Unknown building";
    const thumb = l.photo_url
      ? '<img src="' + h(l.photo_url) + '" alt="" width="112" height="84" loading="lazy" decoding="async" referrerpolicy="no-referrer">'
      : "";
    const facts = [
      l.beds !== null && l.beds !== undefined ? l.beds + " bd" : "",
      l.baths ? l.baths + " ba" : "",
      l.sqft ? l.sqft + " ft²" : "",
      M.floorLabel(l),
      type,
    ].filter(Boolean);
    const net = typeof l.net_effective === "number" && l.net_effective !== l.price ? " (" + money(l.net_effective) + " net)" : "";
    const evidence = [l.light && "Light: " + quote(l.light), l.ceilings && "Ceilings: " + quote(l.ceilings)].filter(Boolean);
    const near = M.nearestAnchor(l, criteria);
    const contact = contactLinks(l);
    const phoneBit = l.contact_phone
      ? ""
      : '<a href="#" data-addphone="' + h(l.id) + '">' + (contact.length ? "Add agent phone" : "No agent phone yet. Add one") + "</a>";
    return (
      '<article class="item">' +
      '<div class="thumb">' + thumb + "</div>" +
      '<div class="text">' +
      "<h3>" + h(label(l)) + ". " + money(l.price) + h(net) + (marks.length ? ' <span class="muted">' + h(marks.join(" · ")) + "</span>" : "") + "</h3>" +
      "<p>" + h(facts.join(" · ")) + "</p>" +
      '<p class="muted">' + h(details(l)) + "</p>" +
      evidence.map((e) => '<p class="muted">' + h(e) + "</p>").join("") +
      '<p class="muted">First seen ' + h(day(l.first_seen)) + (near ? " · " + h(near.miles.toFixed(2) + " mi to " + near.name) : "") + " · score " + s + "</p>" +
      '<div class="links">' + contact.concat(sourceLinks(l)).join("") + phoneBit +
      '<label><input type="checkbox" data-id="' + h(l.id) + '"' + (picked.has(l.id) ? " checked" : "") + ' aria-label="Compare ' + h(label(l)) + '">Compare</label></div>' +
      (l.contact_phone
        ? ""
        : '<form class="addphone" data-form="' + h(l.id) + '">' +
          '<input type="tel" name="phone" placeholder="Agent phone" aria-label="Agent phone" required>' +
          '<input type="text" name="name" placeholder="Name (optional)" aria-label="Agent name">' +
          '<button type="submit" class="btn">Save</button> <span class="note"></span></form>') +
      "</div></article>"
    );
  }

  function summaryLine(rows) {
    const run = data.run;
    const [lo, hi] = criteria.price_target;
    const inBudget = rows.filter(({ l }) => typeof l.price === "number" && l.price >= lo && l.price <= hi).length;
    const latest = run && run.id;
    const fresh = latest ? rows.filter(({ l }) => l.first_seen === latest).length : 0;
    const parts = [
      "<b>" + rows.length + " match" + (rows.length === 1 ? "" : "es") + "</b>",
      inBudget + " in budget (" + money(lo) + "–" + money(hi) + ")",
      fresh + " new",
    ];
    if (!run) return parts.join(" · ") + '<br><span class="dot stale"></span>No runs yet.';
    const now = new Date(data.now);
    const at = new Date(run.id);
    const opts = { timeZone: "America/New_York" };
    const time = new Intl.DateTimeFormat("en-US", { ...opts, hour: "numeric", minute: "2-digit" }).format(at);
    const dayKey = (d) => new Intl.DateTimeFormat("en-CA", { ...opts, year: "numeric", month: "2-digit", day: "2-digit" }).format(d);
    const yesterday = new Date(now.getTime() - 86400000);
    const when = dayKey(at) === dayKey(now) ? "today" : dayKey(at) === dayKey(yesterday) ? "yesterday" : "on " + day(run.id);
    const failed = (run.sources || []).filter((s) => !s.ok).map((s) => siteName(s.site));
    const hours = (now - at) / 3600000;
    const checked = checkedAt
      ? ", checked " + new Intl.DateTimeFormat("en-US", { hour: "numeric", minute: "2-digit" }).format(checkedAt)
      : "";
    return (
      parts.join(" · ") +
      '<br><span class="muted"><span class="dot' + (hours > staleAfterHours(now) || failed.length ? " stale" : "") + '"></span>Listings collected ' + h(time) + " ET " + h(when) + h(checked) +
      (failed.length ? ". " + h(failed.join(" and ")) + " could not be read." : ".") + "</span>"
    );
  }

  function render() {
    const rows = scored();
    const latest = data.run && data.run.id;
    $("line").innerHTML = summaryLine(rows);
    if (!rows.length) {
      $("list").innerHTML = '<p class="muted" style="margin-top: 20px;">Nothing matches these filters.</p>';
    } else {
      let html = "";
      for (let g = 0; g < GROUPS.length; g++) {
        const inGroup = rows.filter(({ l }) => M.bedRank(l) === g);
        if (!inGroup.length) continue;
        html += '<h2 class="group">' + GROUPS[g] + " <span>" + inGroup.length + "</span></h2>";
        html += inGroup.map(({ l, s }) => item(l, s, latest)).join("");
      }
      $("list").innerHTML = html;
    }
    renderCompare();
  }

  function renderCompare() {
    const list = data.listings.filter((l) => picked.has(l.id));
    $("n-compare").textContent = list.length;
    if (list.length < 2) {
      $("compare").innerHTML =
        '<p class="muted" style="margin-top: 16px;">' + (list.length ? "Tick one or two more listings to compare." : "Tick Compare on two or three listings to see them side by side.") + "</p>";
      return;
    }
    const fields = [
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
      ["Score", (l) => M.score(l, criteria)],
      ["Unverified", (l) => h(M.unverified(l).join(", "))],
      ["Contact", (l) => contactLinks(l).concat(sourceLinks(l)).join("<br>")],
    ];
    const head = "<thead><tr><th></th>" + list.map((l) => "<th>" + h(label(l)) + "</th>").join("") + "</tr></thead>";
    const body = "<tbody>" + fields.map(([name, f]) => "<tr><th>" + h(name) + "</th>" + list.map((l) => "<td>" + f(l) + "</td>").join("") + "</tr>").join("") + "</tbody>";
    $("compare").innerHTML = '<div class="scroll" style="margin-top: 12px;"><table>' + head + body + "</table></div>";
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

  // The run is weekdays at 10 AM ET (Jan 2027), so Friday's run has to last
  // the weekend: up to 74 hours on Saturday, Sunday and Monday, 26 otherwise.
  function staleAfterHours(now) {
    const wd = new Intl.DateTimeFormat("en-US", { timeZone: "America/New_York", weekday: "short" }).format(now);
    return wd === "Sat" || wd === "Sun" || wd === "Mon" ? 74 : 26;
  }

  function renderStale() {
    const run = data.run;
    const hours = run ? (new Date(data.now) - new Date(run.id)) / 3600000 : Infinity;
    $("stale").hidden = hours <= staleAfterHours(new Date(data.now));
    $("stale").textContent = !run
      ? "No listings have been collected yet."
      : "The last collection was " + Math.round(hours) + " hours ago. The weekday run may have failed.";
  }

  // Loads the latest listings from the database. Refresh calls this again; it
  // shows whatever the morning run last collected, it doesn't collect. Throws
  // with a message for the page; listings already on screen stay as they are.
  async function load({ keepFilters = false } = {}) {
    let next;
    try {
      const res = await fetch("/clinton-hill/api/listings", { credentials: "same-origin", cache: "no-store", signal: AbortSignal.timeout(15000) });
      if (!res.ok) throw new Error("Could not load listings (" + res.status + ").");
      next = await res.json();
    } catch (e) {
      if (e.name === "TimeoutError") throw new Error("Could not load listings: the site took too long to answer.");
      if (e.name === "Error") throw e;
      throw new Error("Could not load listings. Check your connection and try again.");
    }
    data = next;
    checkedAt = new Date();
    defaults = M.cleanCriteria(data.defaults);
    if (!keepFilters || !criteria) {
      criteria = defaults;
      fillForm(criteria);
    }
    render();
    renderOff();
    renderStale();
  }

  for (const tab of document.querySelectorAll("[data-tab]")) {
    tab.addEventListener("click", () => {
      for (const t of document.querySelectorAll("[data-tab]")) t.setAttribute("aria-selected", String(t === tab));
      for (const p of document.querySelectorAll("[data-panel]")) p.hidden = p.dataset.panel !== tab.dataset.tab;
    });
  }

  $("refresh").addEventListener("click", async () => {
    const b = $("refresh");
    b.disabled = true;
    b.textContent = "Refreshing…";
    $("refreshed").className = "muted";
    $("refreshed").textContent = "";
    const before = data && data.run && data.run.id;
    try {
      await load({ keepFilters: true });
      const after = data.run && data.run.id;
      $("refreshed").textContent = after !== before
        ? "Updated with a newer collection."
        : "Nothing new since the last collection. Listings are collected once a day, in the morning.";
    } catch (e) {
      $("refreshed").className = "warn";
      $("refreshed").textContent = e.message;
    } finally {
      b.disabled = false;
      b.textContent = "Refresh";
    }
  });

  $("filters").addEventListener("input", () => {
    if (!data) return;
    criteria = readForm();
    $("saved").textContent = "";
    render();
  });

  $("list").addEventListener("change", (e) => {
    const id = e.target.dataset && e.target.dataset.id;
    if (!id) return;
    if (e.target.checked && picked.size >= 3) {
      e.target.checked = false;
      window.alert("Three at a time. Untick one to compare another.");
      return;
    }
    if (e.target.checked) picked.add(id);
    else picked.delete(id);
    renderCompare();
  });

  $("list").addEventListener("click", (e) => {
    const id = e.target.dataset && e.target.dataset.addphone;
    if (!id) return;
    e.preventDefault();
    const form = [...document.querySelectorAll("[data-form]")].find((f) => f.dataset.form === id);
    if (form) {
      form.classList.toggle("open");
      if (form.classList.contains("open")) form.phone.focus();
    }
  });

  $("list").addEventListener("submit", async (e) => {
    const form = e.target;
    const id = form.dataset && form.dataset.form;
    if (!id) return;
    e.preventDefault();
    const note = form.querySelector(".note");
    note.textContent = "Saving…";
    const res = await fetch("/clinton-hill/api/contact", {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, phone: form.phone.value, name: form.elements.name.value }),
    });
    const body = await res.json().catch(() => ({}));
    if (!res.ok) {
      note.textContent = body.error || "Not saved (" + res.status + ").";
      return;
    }
    const l = data.listings.find((x) => x.id === id);
    if (l) {
      l.contact_phone = body.contact_phone;
      if (body.contact_name) l.contact_name = body.contact_name;
    }
    render();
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
    if (!window.confirm("Use these filters for everyone on this page and for the morning email?")) return;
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

  load().catch((e) => {
    $("line").textContent = e.message;
  });
}
