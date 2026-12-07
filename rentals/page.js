// HTML for /clinton-hill: the password form, and the app shell with its one
// inline script. Not a site page (DECISIONS.md, decision 17): own inline
// styles, like /admin, in the site's type. Nothing here goes in public/.
//
// The browser code is app() below, sent as text with the matcher from
// match.js, so the page filters and scores with exactly the code the email
// uses. app() must not refer to anything outside itself.

import { MATCHER_SOURCE } from "./match.js";
import { esc } from "./gate.js";

const STYLE = `
body { font-family: "Helvetica Neue", Helvetica, Arial, sans-serif; font-size: 13px; line-height: 18px; color: #333; background: #fff; margin: 0; }
#app { margin: 30px 20px 60px 200px; }
a { color: #0864c7; }
b, th { color: #000; }
p { margin: 0 0 18px; max-width: 500px; }
h2 { font-size: 13px; line-height: 18px; margin: 36px 0 6px; color: #000; }
input, select, button, textarea { font: inherit; color: #000; }
input[type=number] { width: 64px; }
textarea { width: 320px; height: 54px; }
fieldset { border: 0; margin: 0 0 8px; padding: 0; }
fieldset span { display: inline-block; min-width: 110px; }
label { margin-right: 12px; white-space: nowrap; }
table { border-collapse: collapse; }
th, td { text-align: left; vertical-align: top; padding: 0 18px 4px 0; }
th { font-weight: bold; white-space: nowrap; }
td.nowrap { white-space: nowrap; }
.scroll { overflow-x: auto; max-width: 100%; }
.note { color: #595959; }
.warn { color: #b00020; }
details { margin-top: 36px; }
summary { cursor: pointer; }
@media (max-width: 720px) {
  #app { margin: 20px; }
  textarea { width: 100%; }
}
`;

function shell(title, body) {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>${esc(title)}</title>
<style>${STYLE}</style>
</head>
<body>
<div id="app">
${body}
</div>
</body>
</html>`;
}

export function renderGate(message = "") {
  return shell(
    "Clinton Hill",
    `<p><b>Clinton Hill rentals.</b> Enter the password.</p>
${message ? `<p class="warn">${esc(message)}</p>` : ""}
<form method="post" action="/clinton-hill">
<input type="password" name="password" autocomplete="current-password" autofocus aria-label="Password">
<button type="submit">Enter</button>
</form>`,
  );
}

export function renderMessage(title, text, status = "") {
  return shell(title, `<p${status ? ` class="${esc(status)}"` : ""}>${esc(text)}</p><p><a href="/clinton-hill">Clinton Hill listings</a></p>`);
}

export function renderNotConfigured(missing) {
  return shell("Clinton Hill", `<p>Not set up yet. Missing: ${esc(missing.join(", "))}.</p>`);
}

const BODY = `<p id="stale" class="warn" hidden></p>
<p><b>Clinton Hill rentals.</b> <span id="count">Loading…</span></p>

<form id="filters">
<fieldset><span>Beds</span>
<select id="f-beds"><option value="1">1+</option><option value="2">2+</option><option value="3">3+</option><option value="4">4+</option></select>
</fieldset>
<fieldset><span>Show rents</span>
<input type="number" id="f-show-lo" step="100" aria-label="Lowest rent shown"> to <input type="number" id="f-show-hi" step="100" aria-label="Highest rent shown">
&nbsp; target <input type="number" id="f-target-lo" step="100" aria-label="Target rent from"> to <input type="number" id="f-target-hi" step="100" aria-label="Target rent to">
</fieldset>
<fieldset><span>Building</span>
<label><input type="checkbox" id="f-type-brownstone"> brownstone</label>
<label><input type="checkbox" id="f-type-walkup"> walk-up</label>
<label><input type="checkbox" id="f-type-elevator"> elevator</label>
<label><input type="checkbox" id="f-type-new_dev"> new development</label>
<label><input type="checkbox" id="f-type-unknown"> unknown</label>
</fieldset>
<fieldset><span>Exclude</span>
<label><input type="checkbox" id="f-ex-new_dev"> new development</label>
<label><input type="checkbox" id="f-ex-basement"> basement</label>
<label><input type="checkbox" id="f-ex-park_ave"> Park Ave</label>
<label><input type="checkbox" id="f-myrtle"> north of Myrtle or unknown</label>
</fieldset>
<fieldset><span>Dogs</span>
<select id="f-dogs"><option value="yes_or_unknown">allowed or not stated</option><option value="yes">allowed</option><option value="any">any</option></select>
&nbsp; Laundry <select id="f-laundry"><option value="any">any</option><option value="in_unit_or_building">in unit or building</option><option value="in_unit">in unit</option></select>
</fieldset>
<fieldset><span>Near</span>
<input type="number" id="f-miles" step="0.1" min="0.1" max="5" aria-label="Miles"> mi of one of these (name, lat, lng per line):<br>
<span></span><textarea id="f-anchors" aria-label="Anchors"></textarea>
</fieldset>
<p><button type="button" id="save">Save as default</button> <a href="#" id="reset">Reset to default</a> <span id="saved" class="note"></span></p>
</form>

<div class="scroll"><table id="table"></table></div>
<div id="compare"></div>
<details id="off"><summary>Off market</summary><div class="scroll"><table id="offtable"></table></div></details>

<h2>Email</h2>
<form id="subscribe">
<p>Get new matches by email each morning.<br>
<input type="email" id="email" required aria-label="Email" placeholder="you@example.com"> <button type="submit">Subscribe</button> <span id="subnote" class="note"></span></p>
</form>
<p class="note">One email around 6:30 AM when there's something new.</p>

<p id="footer" class="note"></p>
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

  function contactCell(l) {
    const out = [];
    if (l.contact_name) out.push(h(l.contact_name));
    if (l.contact_phone) out.push('<a href="' + h(tel(l.contact_phone)) + '">' + h(l.contact_phone) + "</a>");
    if (l.contact_email) {
      const subject = "Inquiry: " + label(l);
      out.push('<a href="mailto:' + h(l.contact_email) + "?subject=" + h(encodeURIComponent(subject)) + '">email</a>');
    }
    const first = (l.sources || [])[0];
    if (first) out.push('<a href="' + h(first.url) + '" rel="noopener">inquire</a>');
    return out.join("<br>");
  }

  function sourcesCell(l) {
    return (l.sources || []).map((s) => '<a href="' + h(s.url) + '" rel="noopener">' + h(siteName(s.site)) + "</a>").join("<br>");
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

  function render() {
    const rows = scored();
    const latest = data.run && data.run.id;
    $("count").textContent = rows.length + " of " + data.listings.length + " listings match.";
    const head =
      "<tr><th>Compare</th><th>Score</th><th>Listing</th><th>Rent</th><th>Type</th><th>Floor</th><th>Light, ceilings</th>" +
      "<th>Laundry</th><th>Dogs</th><th>Fee</th><th>First seen</th><th>Sources</th><th>Contact</th></tr>";
    const body = rows
      .map(({ l, s }, i) => {
        const marks = [];
        if (i === 0) marks.push("top match");
        if (latest && l.first_seen === latest) marks.push("new");
        if (priceDrop(l)) marks.push("price drop");
        const evidence = [l.light && "Light: " + quote(l.light), l.ceilings && "Ceilings: " + quote(l.ceilings)]
          .filter(Boolean)
          .map(h)
          .join("<br>");
        return (
          "<tr>" +
          '<td><input type="checkbox" data-id="' + h(l.id) + '"' + (picked.has(l.id) ? " checked" : "") + ' aria-label="Compare ' + h(label(l)) + '"></td>' +
          "<td>" + s + (marks.length ? "<br>" + h(marks.join(", ")) : "") + "</td>" +
          '<td class="nowrap">' +
          (l.photo_url ? '<img src="' + h(l.photo_url) + '" width="120" alt="" loading="lazy" referrerpolicy="no-referrer" style="display: block; margin-bottom: 4px;">' : "") +
          h(label(l)) + (l.beds !== null ? "<br>" + h(l.beds + " bd" + (l.baths ? ", " + l.baths + " ba" : "")) : "") + "</td>" +
          '<td class="nowrap">' + rentCell(l) + "</td>" +
          "<td>" + h(M.TYPE_LABEL[l.building_type] || "Unknown") + (l.year_built ? "<br>" + h(l.year_built) : "") + "</td>" +
          "<td>" + h(M.floorLabel(l)) + "</td>" +
          "<td>" + evidence + "</td>" +
          "<td>" + h(String(l.laundry || "unknown").replace("_", " ")) + "</td>" +
          "<td>" + h(l.dogs || "unknown") + "</td>" +
          "<td>" + h(l.broker_fee || "") + "</td>" +
          '<td class="nowrap">' + h(day(l.first_seen)) + "</td>" +
          "<td>" + sourcesCell(l) + "</td>" +
          '<td class="nowrap">' + contactCell(l) + "</td>" +
          "</tr>"
        );
      })
      .join("");
    $("table").innerHTML = rows.length ? head + body : "<tr><td>Nothing matches these filters.</td></tr>";
    renderCompare();
  }

  function renderCompare() {
    const list = data.listings.filter((l) => picked.has(l.id));
    if (list.length < 2) {
      $("compare").innerHTML = list.length ? '<p class="note">Tick one or two more to compare.</p>' : "";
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
      ["Laundry", (l) => h(l.laundry)],
      ["Dogs", (l) => h(l.dogs)],
      ["Fee", (l) => h(l.broker_fee || "")],
      ["Outdoor", (l) => h(l.outdoor || "")],
      ["Nearest", (l) => {
        const n = M.nearestAnchor(l, criteria);
        return n ? h(n.miles.toFixed(2) + " mi to " + n.name) : "";
      }],
      ["Unverified", (l) => h(M.unverified(l).join(", "))],
      ["Contact", (l) => contactCell(l)],
    ];
    const head = "<tr><th></th>" + list.map((l) => "<th>" + h(label(l)) + "</th>").join("") + "</tr>";
    const body = fields.map(([name, f]) => "<tr><th>" + h(name) + "</th>" + list.map((l) => "<td>" + f(l) + "</td>").join("") + "</tr>").join("");
    $("compare").innerHTML = "<h2>Compare</h2><div class=\"scroll\"><table>" + head + body + "</table></div>";
  }

  function renderOff() {
    const off = data.off_market || [];
    $("off").querySelector("summary").textContent = "Off market (" + off.length + ")";
    $("offtable").innerHTML = off.length
      ? "<tr><th>Listing</th><th>Last rent</th><th>Off market</th><th>Sources</th></tr>" +
        off
          .map((l) => "<tr><td>" + h(label(l)) + "</td><td>" + money(l.price) + "</td><td>" + h(day(l.off_market_at)) + "</td><td>" + sourcesCell(l) + "</td></tr>")
          .join("")
      : "<tr><td>None in the last 60 days.</td></tr>";
  }

  function renderFooter() {
    const run = data.run;
    const now = new Date(data.now);
    if (!run) {
      $("footer").textContent = "No runs yet.";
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
    $("footer").textContent = "Updated " + time + " ET " + when + ". " + sources + ".";
    const hours = (now - at) / 3600000;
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

  $("filters").addEventListener("input", () => {
    if (!data) return;
    criteria = readForm();
    render();
  });

  $("table").addEventListener("change", (e) => {
    const id = e.target.dataset && e.target.dataset.id;
    if (!id) return;
    if (e.target.checked && picked.size >= 3) {
      e.target.checked = false;
      $("compare").innerHTML = '<p class="note">Three at a time.</p>';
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
