// npm test — the Clinton Hill rental search (rentals/, functions/clinton-hill/).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

import {
  MATCHER_SOURCE,
  SEED,
  bedRank,
  WEIGHTS,
  cleanCriteria,
  describe,
  failures,
  matches,
  miles,
  score,
  unverified,
} from "./match.js";
import { getDefaults, SCHEMA, writeListings } from "./db.js";
import { isListingUrl, listingId, parseRun, planIngest, priceDrop, southOfMyrtle } from "./ingest.js";

test("search and building pages aren't listing links", () => {
  for (const url of [
    "https://streeteasy.com/for-rent/some-area/price:1-2",
    "https://streeteasy.com/building/example-building",
    "https://www.zillow.com/b/example-building-XyZ/",
    "https://www.zillow.com/apartments/brooklyn-ny/example/1AB/",
    "https://www.zillow.com/some-area-ny/rentals/",
    "https://www.zillow.com/some-area-ny/rentals/2-_beds/",
    "https://www.renthop.com/apartments-for-rent/some-area",
    "not a url",
  ]) assert.equal(isListingUrl(url), false, url);
  for (const url of [
    "https://streeteasy.com/building/example-building/9z",
    "https://streeteasy.com/rental/1?from=/search",
    "https://www.zillow.com/homedetails/1-Example-St-Brooklyn-NY-00000/1_zpid/",
    "https://www.craigslist.org/view/d/example/abc",
  ]) assert.equal(isListingUrl(url), true, url);
});

test("a listing whose only links were search pages still goes off market", () => {
  const listing = good({ sources: [{ site: "streeteasy", url: "https://streeteasy.com/for-rent/some-area" }] });
  let stored = new Map(planIngest(new Map(), parseRun(run("2026-11-30T11:30:00Z", [listing])).run).rows.map((r) => [r.id, r]));
  assert.deepEqual(stored.get(listing.id).sources, []);
  for (const id of ["2026-12-01T11:30:00Z", "2026-12-02T11:30:00Z"]) {
    for (const r of planIngest(stored, parseRun(run(id, [], { streeteasy: "ok" })).run).rows) stored.set(r.id, r);
  }
  assert.equal(stored.get(listing.id).off_market_at, "2026-12-02T11:30:00Z");
});
import { digestSubject, renderDigest } from "./email.js";
import { renderApp } from "./page.js";
import * as gatePage from "../functions/clinton-hill/index.js";
import * as api from "../functions/clinton-hill/api/[[path]].js";

// --- Fixtures --------------------------------------------------------------

const C = cleanCriteria({ ...SEED, anchors: [{ name: "Fort Greene Park", lat: 40.6903, lng: -73.9757 }] });

// A listing that passes every default filter.
const good = (over = {}) => ({
  id: "33 lefferts pl|2",
  address: "33 Lefferts Pl",
  unit: "2",
  lat: 40.6855,
  lng: -73.9625,
  price: 5400,
  beds: 2,
  building_type: "brownstone",
  floor: "2",
  south_of_myrtle: 1,
  on_park_ave: 0,
  light: "Sun-drenched, south-facing",
  ceilings: "11 ft ceilings, original moldings",
  laundry: "in_unit",
  dogs: "yes",
  contact_name: "Jane Agent",
  contact_phone: "(917) 555-0142",
  sources: [{ site: "streeteasy", url: "https://streeteasy.com/rental/1" }],
  ...over,
});

function fakeD1() {
  const sql = new DatabaseSync(":memory:");
  const stmt = (text, args = []) => ({
    bind: (...a) => stmt(text, a),
    all: async () => ({ results: sql.prepare(text).all(...args) }),
    first: async () => sql.prepare(text).get(...args) ?? null,
    run: async () => sql.prepare(text).run(...args),
  });
  return { sql, prepare: (text) => stmt(text), batch: async (list) => { for (const s of list) await s.run(); } };
}

function fakeEnv(over = {}) {
  return {
    CH_COOKIE_SECRET: "test-secret-0123456789",
    CH_INGEST_TOKEN: "ingest-token",
    RESEND_API_KEY: "re_test",
    CH_DB: fakeD1(),
    ...over,
  };
}

function apiCall(env, path, init = {}) {
  const request = new Request(`https://ryanwatt.ca/clinton-hill/api/${path}`, init);
  const route = path.split("?")[0].split("/");
  return api.onRequest({ request, env, params: { path: route } });
}

// Replaces global fetch (used by sendEmail) and records what was sent.
// Fakes Resend (records each email) and the Census geocoder: `places` maps an
// address to [lat, lng]; any other address has no match. geocodeFail: 500s.
function captureEmail(t, { fail = false, places = {}, geocodeFail = false } = {}) {
  const sent = [];
  sent.geocodes = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).startsWith("https://geocoding.geo.census.gov/")) {
      const address = new URL(url).searchParams.get("address").replace(/, Brooklyn, NY$/, "");
      sent.geocodes.push(address);
      if (geocodeFail) return new Response("down", { status: 500 });
      const p = places[address];
      return Response.json({ result: { addressMatches: p ? [{ coordinates: { x: p[1], y: p[0] } }] : [] } });
    }
    sent.push({ url, body: JSON.parse(init.body) });
    return fail ? new Response("nope", { status: 500 }) : Response.json({ id: `em_${sent.length}` });
  };
  t.after(() => {
    globalThis.fetch = original;
  });
  return sent;
}

const run = (id, listings, sources = { streeteasy: "ok", zillow: "ok" }) => ({ run_id: id, sources, listings });

async function subscribe(env, email) {
  env.CH_DB.sql.exec(`CREATE TABLE IF NOT EXISTS subscribers (email TEXT PRIMARY KEY, token TEXT, confirmed_at TEXT, created_at TEXT, unsubscribed_at TEXT)`);
  env.CH_DB.sql
    .prepare("INSERT INTO subscribers VALUES (?, ?, ?, ?, NULL)")
    .run(email, `tok-${email}`, "2026-11-01T00:00:00Z", "2026-11-01T00:00:00Z");
}

// --- match.js --------------------------------------------------------------

test("a listing meeting every default matches", () => {
  assert.deepEqual(failures(good(), C), []);
  assert.equal(matches(good(), C), true);
});

test("each exclusion and filter rejects", () => {
  const cases = {
    beds: { beds: 1 },
    price: { price: 8000 },
    type: { building_type: "elevator" },
    new_dev: { building_type: "new_dev" },
    basement: { floor: "basement" },
    park_ave: { on_park_ave: 1 },
    myrtle: { south_of_myrtle: 0 },
    dogs: { dogs: "no" },
    distance: { lat: 40.72, lng: -73.95 },
  };
  for (const [reason, over] of Object.entries(cases)) {
    assert.ok(failures(good(over), C).includes(reason), `${reason} should fail`);
  }
  // With new_dev allowed as a type, the exclusion still removes it.
  const allowNew = cleanCriteria({ ...C, building_types: ["new_dev"] });
  assert.ok(failures(good({ building_type: "new_dev" }), allowNew).includes("new_dev"));
  assert.ok(!failures(good({ building_type: "new_dev" }), cleanCriteria({ ...allowNew, exclude: [] })).includes("new_dev"));
});

test("unknowns never pass a filter", () => {
  const unknown = { price: null, beds: null, building_type: "unknown", south_of_myrtle: null };
  for (const [k, v] of Object.entries(unknown)) {
    assert.equal(matches(good({ [k]: v }), C), false, `${k} unknown should not match`);
  }
  // Dogs: "yes_or_unknown" lets unknown through, "yes" does not.
  assert.equal(matches(good({ dogs: "unknown" }), C), true);
  assert.equal(matches(good({ dogs: "unknown" }), cleanCriteria({ ...C, dogs: "yes" })), false);
  assert.equal(matches(good({ laundry: "unknown" }), cleanCriteria({ ...C, laundry: "in_unit_or_building" })), false);
  // Unknown building type passes only when "unknown" is ticked.
  assert.equal(matches(good({ building_type: "unknown" }), cleanCriteria({ ...C, building_types: ["brownstone", "unknown"] })), true);
});

test("location: unknown passes and scores 0, known and far fails", () => {
  const nowhere = good({ lat: null, lng: null });
  assert.deepEqual(failures(nowhere, C), []);
  assert.equal(score(nowhere, C), score(good({ lat: 40.6903 + 0.02, lng: -73.9757 }), C));
  assert.ok(unverified(nowhere).includes("location"));
  assert.ok(!unverified(good()).includes("location"));
  assert.deepEqual(failures(good({ lat: 40.72, lng: -73.95 }), C), ["distance"]);
});

test("south of Myrtle from a point", () => {
  assert.equal(southOfMyrtle(40.6817, -73.9622), 1); // 33 Lefferts Pl
  assert.equal(southOfMyrtle(40.6952, -73.9712), 0); // north of Myrtle, Fort Greene
  assert.equal(southOfMyrtle(40.6928, -73.9738), 1); // just south, mid-stretch
  assert.equal(southOfMyrtle(40.6936, -73.9738), 0); // just north, mid-stretch
  assert.equal(southOfMyrtle(null, -73.97), null);
  // West of Flatbush Ave Ext: Brooklyn Heights counts as south, DUMBO north.
  assert.equal(southOfMyrtle(40.6993, -73.9946), 1); // Clark St, north Heights
  assert.equal(southOfMyrtle(40.6904, -73.9965), 1); // Atlantic Ave end of the Heights
  assert.equal(southOfMyrtle(40.7033, -73.9881), 0); // DUMBO
});

test("seed anchors cover Brooklyn Heights", () => {
  const seed = cleanCriteria(SEED);
  const heights = good({ lat: 40.6976, lng: -73.9932 }); // Pierrepont St
  assert.deepEqual(seed.anchors.map((a) => a.name), ["Fort Greene Park", "Brooklyn Heights"]);
  assert.ok(matches({ ...heights, south_of_myrtle: southOfMyrtle(heights.lat, heights.lng) }, seed));
  assert.ok(failures(heights, C).includes("distance"), "Fort Greene Park alone would drop it");
});

test("score weights", () => {
  const atAnchor = { lat: 40.6903, lng: -73.9757 };
  const bare = good({ ...atAnchor, building_type: "elevator", floor: "unknown", light: null, ceilings: null, laundry: "unknown", price: 7000 });
  assert.equal(score(bare, C), WEIGHTS.distance);
  assert.equal(score({ ...bare, lat: null, lng: null }, C), 0, "unknowns earn nothing");
  assert.equal(score({ ...bare, building_type: "brownstone" }, C) - score(bare, C), 30);
  assert.equal(score({ ...bare, building_type: "walkup" }, C) - score(bare, C), 15);
  assert.equal(score({ ...bare, floor: "2" }, C) - score(bare, C), 15);
  assert.equal(score({ ...bare, floor: "garden" }, C) - score(bare, C), 15);
  assert.equal(score({ ...bare, floor: "1" }, C) - score(bare, C), 0);
  assert.equal(score({ ...bare, light: "Bright" }, C) - score(bare, C), 15);
  assert.equal(score({ ...bare, ceilings: "High ceilings" }, C) - score(bare, C), 10);
  assert.equal(score({ ...bare, price: 5500 }, C) - score(bare, C), 5);
  assert.equal(score({ ...bare, laundry: "in_unit" }, C) - score(bare, C), 5);
  assert.equal(score(good(atAnchor), C), 90, "the best possible listing");
  // Distance falls off linearly to zero at max_anchor_miles.
  const half = score({ ...bare, lat: 40.6903 + 0.5 / 69.05, lng: -73.9757 }, C);
  assert.ok(half >= 4 && half <= 6, `half a mile scores about 5, got ${half}`);
  assert.ok(Math.abs(miles({ lat: 40.6903, lng: -73.9757 }, { lat: 40.6847, lng: -73.963 }) - 0.76) < 0.05);
});

test("defaults round trip through cleanCriteria", () => {
  const once = cleanCriteria(SEED);
  assert.deepEqual(cleanCriteria(JSON.parse(JSON.stringify(once))), once);
  assert.deepEqual(once.price_show, [4000, 7500]);
  const junk = cleanCriteria({ beds_min: "lots", price_show: [9000, 3000], building_types: ["castle", "walkup"], email_when_empty: true, x: 1 });
  assert.deepEqual(junk.price_show, [3000, 9000]);
  assert.deepEqual(junk.building_types, ["walkup"]);
  assert.equal(junk.beds_min, SEED.beds_min);
  assert.equal("email_when_empty" in junk, false, "the email can't be switched to send on empty days");
  assert.equal("x" in junk, false);
  assert.match(describe(once), /2\+ beds/);
});

test("the browser gets the same matcher", () => {
  const M = (0, eval)(MATCHER_SOURCE);
  assert.equal(M.score(good(), C), score(good(), C));
  assert.deepEqual(M.failures(good({ dogs: "no" }), C), failures(good({ dogs: "no" }), C));
  const page = renderApp();
  const script = page.slice(page.indexOf("<script>") + 8, page.lastIndexOf("</script>"));
  assert.equal(script.includes("</script"), false);
  assert.doesNotThrow(() => new Function(script), "the inline script parses");
});

// Runs the page's own script against a stub document, far enough to press
// Refresh and read what it says.
async function refreshPage(responses) {
  const els = new Map();
  const el = (id) => {
    if (!els.has(id)) {
      const on = {};
      els.set(id, {
        id, dataset: {}, style: {}, options: [], elements: {}, value: "", textContent: "", innerHTML: "", className: "", hidden: false, disabled: false, checked: false,
        addEventListener: (type, fn) => (on[type] = fn),
        setAttribute() {}, querySelector: () => null, querySelectorAll: () => [],
        fire: (type) => on[type]({ target: {}, preventDefault() {} }),
      });
    }
    return els.get(id);
  };
  const document = { getElementById: el, querySelector: () => null, querySelectorAll: () => [] };
  const fetch = async () => {
    const r = responses.shift();
    if (r instanceof Error) throw r;
    return r;
  };
  const page = renderApp();
  const script = page.slice(page.indexOf("<script>") + 8, page.lastIndexOf("</script>"));
  new Function("document", "window", "fetch", script)(document, {}, fetch);
  const settle = () => new Promise((done) => setTimeout(done, 5));
  await settle();
  return { el, press: async () => { await el("refresh").fire("click"); await settle(); } };
}

const collected = (id) => Response.json({ listings: [], off_market: [], run: { id, sources: [] }, defaults: C, now: "2027-01-01T20:00:00Z" });

test("Refresh says what happened: nothing new, a newer collection, or a failure", async () => {
  const offline = new TypeError("Failed to fetch");
  const { el, press } = await refreshPage([
    collected("2026-12-30T00:02:00Z"),
    collected("2026-12-30T00:02:00Z"),
    collected("2027-01-01T11:30:00Z"),
    offline,
    new Response("", { status: 503 }),
    new DOMException("timed out", "TimeoutError"),
  ]);
  assert.equal(el("refreshed").textContent, "", "quiet until pressed");
  await press();
  assert.match(el("refreshed").textContent, /^Nothing new/);
  await press();
  assert.match(el("refreshed").textContent, /^Updated/);
  const shown = el("line").innerHTML;
  for (const expected of [/connection/, /503/, /too long/]) {
    await press();
    assert.match(el("refreshed").textContent, expected);
    assert.equal(el("refreshed").className, "warn");
    assert.equal(el("line").innerHTML, shown, "listings stay on screen");
    assert.equal(el("refresh").disabled, false);
    assert.equal(el("refresh").textContent, "Refresh");
  }
});

test("a failed first load says so", async () => {
  const { el } = await refreshPage([new TypeError("Failed to fetch")]);
  assert.match(el("line").textContent, /Could not load listings/);
});

test("schema.sql and db.js agree", () => {
  const norm = (s) => s.replace(/--.*$/gm, "").replace(/\s+/g, " ").trim();
  const fromFile = readFileSync(new URL("./schema.sql", import.meta.url), "utf8")
    .replace(/--.*$/gm, "")
    .split(";")
    .map(norm)
    .filter(Boolean);
  assert.deepEqual(fromFile, SCHEMA.map(norm));
});

// --- ingest.js -------------------------------------------------------------

test("addresses normalize to one id", () => {
  assert.equal(listingId("33 Lefferts Place", "Apt #2"), listingId("33 lefferts pl", "2"));
  assert.equal(listingId("113 Gates Avenue, Brooklyn, NY", ""), "113 gates ave|");
});

test("a new listing, a price change, and merged sources", () => {
  const first = parseRun(run("2026-11-30T11:30:00Z", [good()])).run;
  const p1 = planIngest(new Map(), first);
  assert.equal(p1.counts.new, 1);
  const stored = new Map(p1.rows.map((r) => [r.id, r]));
  const second = parseRun(
    run("2026-12-01T11:30:00Z", [
      good({ price: 5200, light: null, sources: [{ site: "zillow", url: "https://zillow.com/x" }] }),
    ]),
  ).run;
  const p2 = planIngest(stored, second);
  const row = p2.rows[0];
  assert.equal(p2.counts.updated, 1);
  assert.equal(row.first_seen, "2026-11-30T11:30:00Z");
  assert.deepEqual(row.price_history.map((h) => h.price), [5400, 5200]);
  assert.equal(row.light, "Sun-drenched, south-facing", "a missing value keeps the known one");
  assert.deepEqual(row.sources.map((s) => s.site), ["streeteasy", "zillow"]);
});

test("off market only after two successful misses from every source; failed sources don't count", () => {
  const listing = good({ sources: [{ site: "streeteasy", url: "https://a" }, { site: "zillow", url: "https://b" }] });
  let stored = new Map(planIngest(new Map(), parseRun(run("2026-11-30T11:30:00Z", [listing])).run).rows.map((r) => [r.id, r]));
  const step = (id, sources) => {
    const plan = planIngest(stored, parseRun(run(id, [], sources)).run);
    for (const r of plan.rows) stored.set(r.id, r);
    return plan;
  };
  // Zillow fails twice: StreetEasy misses count, Zillow's don't.
  assert.equal(step("2026-12-01T11:30:00Z", { streeteasy: "ok", zillow: "failed: 503" }).counts.off_market, 0);
  assert.equal(step("2026-12-02T11:30:00Z", { streeteasy: "ok", zillow: "failed: 503" }).counts.off_market, 0);
  assert.equal(stored.get(listing.id).off_market_at, null);
  // Zillow left out of the report entirely is treated as failed, too.
  assert.equal(step("2026-12-03T11:30:00Z", { streeteasy: "ok" }).counts.off_market, 0);
  assert.equal(step("2026-12-04T11:30:00Z", { streeteasy: "ok", zillow: "ok" }).counts.off_market, 0);
  assert.equal(step("2026-12-05T11:30:00Z", { streeteasy: "ok", zillow: "ok" }).counts.off_market, 1);
  assert.equal(stored.get(listing.id).off_market_at, "2026-12-05T11:30:00Z");
});

test("bad ingest bodies are refused", () => {
  assert.equal(parseRun(null).ok, false);
  assert.equal(parseRun({ run_id: "yesterday", sources: { a: "ok" }, listings: [] }).ok, false);
  assert.equal(parseRun({ run_id: "2026-11-30T11:30:00Z", sources: {}, listings: [] }).ok, false);
  const r = parseRun(run("2026-11-30T11:30:00Z", [{ price: 1 }, good({ photo_url: "javascript:alert(1)" })]));
  assert.equal(r.run.skipped, 1, "a listing without an address is skipped");
  assert.equal(r.run.listings[0].photo_url, null);
});

// --- email.js --------------------------------------------------------------

test("digest subject and unsubscribe header", () => {
  const items = [
    { listing: good({ address: "33 Lefferts Pl", unit: "2", price: 4650 }), score: 80 },
    { listing: good({ id: "b", address: "1 Clifton Pl", unit: "" }), score: 60 },
  ];
  assert.equal(digestSubject({ top: items }), "Clinton Hill: 2 new 2BRs – top: 33 Lefferts Pl #2, $4,650");
  assert.equal(digestSubject({ top: items.slice(0, 1) }), "Clinton Hill: 1 new 2BR – top: 33 Lefferts Pl #2, $4,650");
  assert.equal(digestSubject({ top: items, total: 7 }), "Clinton Hill: 7 new 2BRs – top: 33 Lefferts Pl #2, $4,650");
  assert.equal(
    digestSubject({ top: [items[0], { listing: good({ beds: 3 }), score: 1 }] }),
    "Clinton Hill: 2 new matches – top: 33 Lefferts Pl #2, $4,650",
  );
  assert.equal(
    digestSubject({ close: [{ listing: good({ address: "1 Clifton Pl", unit: "" }), miss: "park_ave" }] }),
    "Clinton Hill: 1 close call – top: 1 Clifton Pl, $5,400",
  );
  assert.equal(
    digestSubject({ drops: [{ listing: good({ price: 5450 }), from: 5800 }] }),
    "Clinton Hill: 1 price drop – 33 Lefferts Pl #2, $5,800 → $5,450",
  );
  const m = renderDigest({ top: items, criteria: C, unsubscribeUrl: "https://ryanwatt.ca/clinton-hill/api/unsubscribe?t=abc" });
  assert.equal(m.headers["List-Unsubscribe"], "<https://ryanwatt.ca/clinton-hill/api/unsubscribe?t=abc>");
  assert.match(m.html, /href="tel:9175550142"[^>]*>Call agent</);
  assert.match(m.html, /View listing/);
  assert.doesNotMatch(m.html, /style="[^"]*"[^ >]/, "inline styles stay inside their quotes");
  assert.doesNotMatch(renderDigest({ top: [{ listing: good({ address: "<b>x</b>" }), score: 1 }], criteria: C, unsubscribeUrl: "u" }).html, /<b>x<\/b>/);
});

test("digest cards: photo, distance or unverified location, close calls and drops", () => {
  const photo = "https://photos.example.com/1.jpg";
  const m = renderDigest({
    top: [
      { listing: good({ photo_url: photo, baths: 1, sqft: 950 }), score: 90 },
      { listing: good({ id: "b", address: "1 Clifton Pl", lat: null, lng: null }), score: 70 },
    ],
    total: 6,
    close: [{ listing: good({ id: "c", address: "9 Grand Ave", building_type: "elevator" }), score: 40, miss: "type" }],
    drops: [{ listing: good({ id: "d", address: "5 Cambridge Pl", price: 5450 }), from: 5800 }],
    criteria: C,
    unsubscribeUrl: "u",
  });
  assert.match(m.html, new RegExp(`<a href="https://streeteasy.com/rental/1"><img src="${photo}"`));
  assert.match(m.html, /2BR, 1 bath · 950 sq ft · Brownstone · 2nd floor/);
  assert.match(m.html, /0\.\d mi from Fort Greene Park/);
  assert.match(m.html, /location unverified/);
  assert.match(m.html, /4 more on the page/);
  assert.match(m.html, /9 Grand Ave #2<\/a>, \$5,400: elevator building/);
  assert.match(m.html, /5 Cambridge Pl #2<\/a>, \$5,800 → \$5,450/);
  assert.equal((m.html.match(/<img/g) || []).length, 1, "no image without a photo_url, and no tracking pixel");
  assert.match(m.text, /Close calls\n9 Grand Ave #2, \$5,400: elevator building/);
});

test("price drop is today's fall only", () => {
  const h = (...p) => ({ price_history: p.map(([date, price]) => ({ date, price })) });
  assert.equal(priceDrop(h(["2026-12-01", 5800], ["2026-12-02", 5450]), "2026-12-02"), 5800);
  assert.equal(priceDrop(h(["2026-12-01", 5800], ["2026-12-02", 5450]), "2026-12-03"), null);
  assert.equal(priceDrop(h(["2026-12-01", 5450], ["2026-12-02", 5800]), "2026-12-02"), null);
  assert.equal(priceDrop(h(["2026-12-02", 5450]), "2026-12-02"), null);
});

// --- No password ---------------------------------------------------------

test("open: the app and the API are served without a password", async () => {
  const env = fakeEnv();
  const page = await gatePage.onRequestGet({ request: new Request("https://ryanwatt.ca/clinton-hill"), env });
  assert.equal(page.status, 200);
  const text = await page.text();
  assert.match(text, /Use these filters/);
  assert.doesNotMatch(text, /type="password"/);
  assert.equal(page.headers.get("x-robots-tag"), "noindex, nofollow");
  assert.equal((await apiCall(env, "listings")).status, 200);
  assert.equal(gatePage.onRequestPost, undefined, "no password form to post to");
});

test("open: writes are limited per visitor, and no IP is stored", async (t) => {
  captureEmail(t);
  const env = fakeEnv();
  const ip = (n) => ({ "cf-connecting-ip": `203.0.113.${n}`, "content-type": "application/json" });
  const sub = (n) => apiCall(env, "subscribe", { method: "POST", headers: ip(n), body: JSON.stringify({ email: "a@example.com" }) });
  for (let i = 0; i < 3; i++) assert.equal((await sub(9)).status, 200);
  assert.equal((await sub(9)).status, 429);
  assert.equal((await sub(10)).status, 200, "another visitor is not blocked");
  const put = () => apiCall(env, "defaults", { method: "PUT", headers: ip(9), body: JSON.stringify(C) });
  for (let i = 0; i < 20; i++) assert.equal((await put()).status, 200);
  assert.equal((await put()).status, 429);
  const keys = env.CH_DB.sql.prepare("SELECT key FROM attempts").all();
  assert.ok(keys.length && keys.every((k) => !k.key.includes("203.0.113")));
});

test("nothing is served without the secret and the database", async () => {
  for (const env of [fakeEnv({ CH_COOKIE_SECRET: "" }), fakeEnv({ CH_DB: undefined })]) {
    const res = await gatePage.onRequestGet({ request: new Request("https://ryanwatt.ca/clinton-hill"), env });
    assert.equal(res.status, 503);
    assert.equal((await apiCall(env, "listings")).status, 503);
  }
});

// --- Ingest endpoint -------------------------------------------------------

const ingestCall = (env, payload, { token = "ingest-token", query = "" } = {}) =>
  apiCall(env, `ingest${query}`, {
    method: "POST",
    headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
    body: JSON.stringify(payload),
  });

test("ingest: wrong token", async () => {
  const env = fakeEnv();
  assert.equal((await ingestCall(env, run("2026-11-30T11:30:00Z", []), { token: "nope" })).status, 401);
  assert.equal((await apiCall(env, "ingest", { method: "POST" })).status, 401);
});

test("ingest: emails new matches once, and a repeat run emails nothing", async (t) => {
  const sent = captureEmail(t);
  const env = fakeEnv();
  await subscribe(env, "a@example.com");
  await subscribe(env, "b@example.com");
  const payload = run("2026-11-30T11:30:00Z", [good(), good({ address: "9 Grand Ave", building_type: "elevator" })]);

  const first = await (await ingestCall(env, payload)).json();
  assert.deepEqual(
    { new: first.new, updated: first.updated, off_market: first.off_market, matched_new: first.matched_new, emailed: first.emailed },
    { new: 2, updated: 0, off_market: 0, matched_new: 1, emailed: 2 },
  );
  assert.equal(sent.length, 2);
  assert.equal(sent[0].body.subject, "Clinton Hill: 1 new 2BR – top: 33 Lefferts Pl #2, $5,400");
  assert.match(sent[0].body.html, /Close calls<\/b><br><a [^>]*>9 Grand Ave #2<\/a>, \$5,400: elevator building/);
  assert.equal(sent[0].body.headers["List-Unsubscribe-Post"], "List-Unsubscribe=One-Click");

  const again = await (await ingestCall(env, payload)).json();
  assert.equal(again.repeat, true);
  assert.equal(again.emailed, 0);
  assert.equal(sent.length, 2, "no second email");
  assert.equal(env.CH_DB.sql.prepare("SELECT COUNT(*) AS n FROM listings").get().n, 2);

  // The next day it is no longer new: nothing sent.
  const next = await (await ingestCall(env, run("2026-12-01T11:30:00Z", payload.listings))).json();
  assert.equal(next.matched_new, 0);
  assert.equal(sent.length, 2);
});

test("ingest: an empty day sends nothing", async (t) => {
  const sent = captureEmail(t);
  const env = fakeEnv();
  await subscribe(env, "a@example.com");
  // Misses two rules: not a match and not a close call.
  const res = await (await ingestCall(env, run("2026-11-30T11:30:00Z", [good({ dogs: "no", on_park_ave: 1 })]))).json();
  assert.deepEqual([res.matched_new, res.close_new, res.price_drops, res.emailed], [0, 0, 0, 0]);
  assert.equal(sent.length, 0);
});

test("ingest: a close call alone is emailed once", async (t) => {
  const sent = captureEmail(t);
  const env = fakeEnv();
  await subscribe(env, "a@example.com");
  const payload = run("2026-11-30T11:30:00Z", [good({ on_park_ave: 1 })]);
  const res = await (await ingestCall(env, payload)).json();
  assert.deepEqual([res.matched_new, res.close_new, res.emailed], [0, 1, 1]);
  assert.equal(sent[0].body.subject, "Clinton Hill: 1 close call – top: 33 Lefferts Pl #2, $5,400");
  assert.match(sent[0].body.html, /: on Park Ave/);
  await ingestCall(env, payload);
  assert.equal(sent.length, 1, "not repeated");
});

test("ingest: geocodes missing locations once per address, and a failed lookup doesn't block", async (t) => {
  const env = fakeEnv();
  await subscribe(env, "a@example.com");
  const bare = (over) => good({ lat: null, lng: null, south_of_myrtle: null, ...over });
  const listings = [bare({ unit: "1" }), bare({ unit: "3" }), bare({ address: "1 Nowhere St" })];
  {
    const sent = captureEmail(t, { places: { "33 Lefferts Pl": [40.6817, -73.9622] } });
    const res = await (await ingestCall(env, run("2026-11-30T11:30:00Z", listings))).json();
    assert.equal(res.geocoded, 2);
    assert.deepEqual(sent.geocodes.sort(), ["1 Nowhere St", "33 Lefferts Pl"], "one lookup per address");
    const row = env.CH_DB.sql.prepare("SELECT lat, lng, south_of_myrtle FROM listings WHERE id = '33 lefferts pl|1'").get();
    assert.deepEqual({ ...row }, { lat: 40.6817, lng: -73.9622, south_of_myrtle: 1 });
    // Placed listings match; the unplaced one fails only Myrtle, so it's a close call.
    assert.deepEqual([res.matched_new, res.close_new], [2, 1]);
  }
  {
    const sent = captureEmail(t, { geocodeFail: true });
    const res = await ingestCall(env, run("2026-12-01T11:30:00Z", listings));
    assert.equal(res.status, 200);
    assert.deepEqual(sent.geocodes, ["1 Nowhere St"], "placed addresses are not looked up again");
    assert.equal((await res.json()).geocoded, 0);
  }
});

test("ingest: backfills existing listings with no location", async (t) => {
  const env = fakeEnv();
  captureEmail(t, { geocodeFail: true });
  await ingestCall(env, run("2026-11-30T11:30:00Z", [good({ lat: null, lng: null })]));
  const sent = captureEmail(t, { places: { "33 Lefferts Pl": [40.6817, -73.9622] } });
  // The next run doesn't list it at all, but it's still active.
  const res = await (await ingestCall(env, run("2026-12-01T11:30:00Z", [], { craigslist: "ok" }))).json();
  assert.equal(res.geocoded, 1);
  assert.deepEqual(sent.geocodes, ["33 Lefferts Pl"]);
  assert.equal(env.CH_DB.sql.prepare("SELECT lat FROM listings").get().lat, 40.6817);
});

test("ingest: price drops on listings already sent, once per drop", async (t) => {
  const sent = captureEmail(t);
  const env = fakeEnv();
  await subscribe(env, "a@example.com");
  await ingestCall(env, run("2026-11-30T11:30:00Z", [good({ price: 5800 })]));
  assert.equal(sent.length, 1);
  // Unsent listings' drops are not news.
  await ingestCall(env, run("2026-11-30T12:00:00Z", [good({ id: "x", address: "7 Other St", building_type: "elevator", on_park_ave: 1 })]));

  const drop = run("2026-12-01T11:30:00Z", [good({ price: 5450 })]);
  const res = await (await ingestCall(env, drop)).json();
  assert.deepEqual([res.price_drops, res.emailed], [1, 1]);
  assert.equal(sent[1].body.subject, "Clinton Hill: 1 price drop – 33 Lefferts Pl #2, $5,800 → $5,450");
  await ingestCall(env, drop);
  assert.equal(sent.length, 2, "a retried run doesn't repeat the drop");

  await ingestCall(env, run("2026-12-02T11:30:00Z", [good({ price: 5200 })]));
  assert.equal(sent.length, 3, "a second drop is news again");
  assert.match(sent[2].body.subject, /\$5,450 → \$5,200$/);
});

test("ingest: a failed send is reported, and the retry sends it", async (t) => {
  const env = fakeEnv();
  await subscribe(env, "a@example.com");
  const payload = run("2026-11-30T11:30:00Z", [good()]);
  {
    const failing = captureEmail(t, { fail: true });
    const res = await ingestCall(env, payload);
    assert.equal(res.status, 502);
    assert.match((await res.json()).email_errors[0], /Resend 500/);
    assert.equal(failing.length, 1);
  }
  const ok = captureEmail(t);
  assert.equal((await (await ingestCall(env, payload)).json()).emailed, 1);
  assert.equal(ok.length, 1);
});

test("ingest: dry run counts and renders without writing or sending", async (t) => {
  const sent = captureEmail(t);
  const env = fakeEnv();
  await subscribe(env, "a@example.com");
  const res = await (await ingestCall(env, run("2026-11-30T11:30:00Z", [good()]), { query: "?dry_run=1" })).json();
  assert.equal(res.dry_run, true);
  assert.equal(res.new, 1);
  assert.equal(res.matched_new, 1);
  assert.match(res.email.subject, /^Clinton Hill: 1 new 2BR/);
  assert.equal(sent.length, 0);
  assert.equal(env.CH_DB.sql.prepare("SELECT COUNT(*) AS n FROM listings").get().n, 0);
  assert.equal(env.CH_DB.sql.prepare("SELECT COUNT(*) AS n FROM runs").get().n, 0);
  assert.equal(env.CH_DB.sql.prepare("SELECT COUNT(*) AS n FROM settings").get().n, 0);
});

// --- Defaults and subscriptions -------------------------------------------

test("defaults: shared and cleaned", async () => {
  const env = fakeEnv();
  const put = await apiCall(env, "defaults", {
    method: "PUT",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ ...C, beds_min: 3, email_when_empty: true }),
  });
  assert.equal(put.status, 200);
  const got = await (await apiCall(env, "defaults")).json();
  assert.equal(got.defaults.beds_min, 3);
  assert.equal("email_when_empty" in got.defaults, false);
});

test("defaults: a private anchor is used by the email but never sent to the page", async () => {
  const env = fakeEnv();
  const home = { name: "Home", lat: 40.6871, lng: -73.9661 };
  const put = (anchors) =>
    apiCall(env, "defaults", { method: "PUT", headers: { "content-type": "application/json" }, body: JSON.stringify({ ...C, anchors }) });
  const saved = await (await put([...C.anchors, home])).json();
  assert.deepEqual(saved.defaults.anchors.map((a) => a.name), ["Fort Greene Park"]);
  for (const path of ["defaults", "listings"]) {
    assert.doesNotMatch(await (await apiCall(env, path)).text(), /Home|40\.6871/, path);
  }
  // Saving from the page (which never had it) keeps it for the email.
  await put(C.anchors);
  const stored = (await getDefaults(env.CH_DB)).criteria;
  assert.deepEqual(stored.anchors.map((a) => a.name), ["Home", "Fort Greene Park"]);
});

test("subscribe, confirm, unsubscribe", async (t) => {
  const sent = captureEmail(t);
  const env = fakeEnv();
  const sub = (email) =>
    apiCall(env, "subscribe", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ email }) });
  assert.equal((await sub("not-an-email")).status, 400);
  assert.equal((await sub("Ryan@Example.com")).status, 200);
  assert.equal(sent.length, 1);
  const link = sent[0].body.text.match(/confirm\?t=([0-9a-f]+)/);
  assert.ok(link, "the confirmation email has a link");
  const row = () => env.CH_DB.sql.prepare("SELECT * FROM subscribers WHERE email = 'ryan@example.com'").get();
  assert.equal(row().confirmed_at, null);
  assert.equal((await apiCall(env, `confirm?t=${link[1]}`)).status, 200);
  assert.ok(row().confirmed_at);
  assert.equal((await (await sub("ryan@example.com")).json()).message, "Already subscribed.");
  assert.equal((await apiCall(env, "confirm?t=wrong")).status, 404);
  assert.equal((await apiCall(env, `unsubscribe?t=${link[1]}`)).status, 200);
  assert.ok(row().unsubscribed_at);
  assert.equal((await apiCall(env, `unsubscribe?t=${link[1]}`, { method: "POST" })).status, 200);
});

// --- Page order and agent phones -------------------------------------------

test("bedRank: 2 bedrooms first, then 3, then 4+, then the rest", () => {
  const order = [{ beds: 1 }, { beds: 4 }, { beds: 3 }, { beds: null }, { beds: 2 }, { beds: 5 }]
    .sort((a, b) => bedRank(a) - bedRank(b))
    .map((l) => l.beds);
  assert.deepEqual(order.slice(0, 2), [2, 3]);
  assert.deepEqual(order.slice(2, 4).sort(), [4, 5]);
  const M = (0, eval)(MATCHER_SOURCE);
  assert.equal(M.bedRank({ beds: 3 }), 1, "the browser gets bedRank too");
});

test("contact: a typed-in agent phone is saved on the listing", async () => {
  const env = fakeEnv();
  await apiCall(env, "listings"); // creates the tables
  await writeListings(env.CH_DB, [{ id: "1-main-st|2", address: "1 Main St", unit: "2", beds: 2, first_seen: "2026-12-01T11:00:00Z", last_seen: "2026-12-01T11:00:00Z" }]);
  const post = (body, headers = {}) =>
    apiCall(env, "contact", { method: "POST", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify(body) });
  assert.equal((await post({ id: "1-main-st|2", phone: "call me" })).status, 400);
  assert.equal((await post({ id: "nope", phone: "(718) 555-0100" })).status, 404);
  const ok = await post({ id: "1-main-st|2", phone: "(718) 555-0100", name: "Dana" });
  assert.equal(ok.status, 200);
  const row = env.CH_DB.sql.prepare("SELECT contact_name, contact_phone FROM listings").get();
  assert.deepEqual({ ...row }, { contact_name: "Dana", contact_phone: "(718) 555-0100" });
});
