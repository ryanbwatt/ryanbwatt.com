// npm test — the Clinton Hill rental search (rentals/, functions/clinton-hill/).
import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";

import {
  MATCHER_SOURCE,
  SEED,
  WEIGHTS,
  cleanCriteria,
  describe,
  failures,
  matches,
  miles,
  score,
} from "./match.js";
import { SCHEMA } from "./db.js";
import { listingId, parseRun, planIngest } from "./ingest.js";
import { digestSubject, renderDigest } from "./email.js";
import { makeCookie, MAX_AGE } from "./gate.js";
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
    CH_PASSWORD: "clinton-hill",
    CH_COOKIE_SECRET: "test-secret-0123456789",
    CH_INGEST_TOKEN: "ingest-token",
    RESEND_API_KEY: "re_test",
    CH_DB: fakeD1(),
    ...over,
  };
}

async function cookieHeader(env, now = Date.now()) {
  return (await makeCookie(env.CH_COOKIE_SECRET, now)).split(";")[0];
}

function apiCall(env, path, init = {}) {
  const request = new Request(`https://ryanwatt.ca/clinton-hill/api/${path}`, init);
  const route = path.split("?")[0].split("/");
  return api.onRequest({ request, env, params: { path: route } });
}

// Replaces global fetch (used by sendEmail) and records what was sent.
function captureEmail(t, { fail = false } = {}) {
  const sent = [];
  const original = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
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
  const unknown = { price: null, beds: null, building_type: "unknown", south_of_myrtle: null, lat: null, lng: null };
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
  assert.equal(digestSubject(items), "Clinton Hill: 2 new 2BRs (top: 33 Lefferts Pl #2, $4,650)");
  assert.equal(digestSubject(items.slice(0, 1)), "Clinton Hill: 1 new 2BR (top: 33 Lefferts Pl #2, $4,650)");
  assert.equal(
    digestSubject([items[0], { listing: good({ beds: 3 }), score: 1 }]),
    "Clinton Hill: 2 new matches (top: 33 Lefferts Pl #2, $4,650)",
  );
  const m = renderDigest({ items, criteria: C, unsubscribeUrl: "https://ryanwatt.ca/clinton-hill/api/unsubscribe?t=abc" });
  assert.equal(m.headers["List-Unsubscribe"], "<https://ryanwatt.ca/clinton-hill/api/unsubscribe?t=abc>");
  assert.match(m.html, /href="tel:9175550142"/);
  assert.doesNotMatch(m.html, /style="[^"]*"[^ >]/, "inline styles stay inside their quotes");
  assert.doesNotMatch(renderDigest({ items: [{ listing: good({ address: "<b>x</b>" }), score: 1 }], criteria: C, unsubscribeUrl: "u" }).html, /<b>x<\/b>/);
});

// --- The gate --------------------------------------------------------------

test("gate: form when signed out, app with a valid cookie", async () => {
  const env = fakeEnv();
  const out = await gatePage.onRequestGet({ request: new Request("https://ryanwatt.ca/clinton-hill"), env });
  assert.equal(out.status, 200);
  assert.match(await out.text(), /type="password"/);
  assert.equal(out.headers.get("x-robots-tag"), "noindex, nofollow");
  const signedIn = await gatePage.onRequestGet({
    request: new Request("https://ryanwatt.ca/clinton-hill", { headers: { cookie: await cookieHeader(env) } }),
    env,
  });
  assert.match(await signedIn.text(), /Save as default/);
});

test("gate: bad password, then the right one", async () => {
  const env = fakeEnv();
  const post = (password) =>
    gatePage.onRequestPost({
      request: new Request("https://ryanwatt.ca/clinton-hill", {
        method: "POST",
        body: new URLSearchParams({ password }),
        headers: { "cf-connecting-ip": "203.0.113.9" },
      }),
      env,
    });
  const wrong = await post("brooklyn");
  assert.equal(wrong.status, 401);
  assert.equal(wrong.headers.get("set-cookie"), null);
  const right = await post("clinton-hill");
  assert.equal(right.status, 303);
  const cookie = right.headers.get("set-cookie");
  assert.match(cookie, /^ch=\d+\.[0-9a-f]{64}; HttpOnly; Secure; SameSite=Lax; Path=\/clinton-hill; Max-Age=2592000$/);
  // No IP address is stored, only a keyed hash.
  const keys = env.CH_DB.sql.prepare("SELECT key FROM attempts").all();
  assert.ok(keys.length && keys.every((k) => !k.key.includes("203.0.113.9")));
});

test("gate: wrong passwords are limited to ten a minute", async () => {
  const env = fakeEnv();
  const post = (password) =>
    gatePage.onRequestPost({
      request: new Request("https://ryanwatt.ca/clinton-hill", {
        method: "POST",
        body: new URLSearchParams({ password }),
        headers: { "cf-connecting-ip": "198.51.100.1" },
      }),
      env,
    });
  for (let i = 0; i < 10; i++) assert.equal((await post("nope")).status, 401);
  assert.equal((await post("clinton-hill")).status, 429);
});

test("gate: forged and expired cookies, and the API without a cookie", async () => {
  const env = fakeEnv();
  const forged = `ch=${Date.now() + 1e9}.${"0".repeat(64)}`;
  const other = (await makeCookie("someone-else's-secret")).split(";")[0];
  const expired = await cookieHeader(env, Date.now() - (MAX_AGE + 60) * 1000);
  for (const cookie of [forged, other, expired, "ch=garbage", ""]) {
    const page = await gatePage.onRequestGet({
      request: new Request("https://ryanwatt.ca/clinton-hill", { headers: { cookie } }),
      env,
    });
    assert.match(await page.text(), /type="password"/, `cookie "${cookie.slice(0, 20)}" should not get in`);
    const res = await apiCall(env, "listings", { headers: { cookie } });
    assert.equal(res.status, 401);
  }
  assert.equal((await apiCall(env, "listings", { headers: { cookie: await cookieHeader(env) } })).status, 200);
});

test("nothing is served without the secrets", async () => {
  const env = fakeEnv({ CH_PASSWORD: "" });
  const res = await gatePage.onRequestGet({ request: new Request("https://ryanwatt.ca/clinton-hill"), env });
  assert.equal(res.status, 503);
  assert.equal((await apiCall(env, "listings")).status, 503);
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
  assert.equal(sent[0].body.subject, "Clinton Hill: 1 new 2BR (top: 33 Lefferts Pl #2, $5,400)");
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

test("ingest: no email when nothing new matches", async (t) => {
  const sent = captureEmail(t);
  const env = fakeEnv();
  await subscribe(env, "a@example.com");
  const res = await (await ingestCall(env, run("2026-11-30T11:30:00Z", [good({ dogs: "no" })]))).json();
  assert.equal(res.matched_new, 0);
  assert.equal(res.emailed, 0);
  assert.equal(sent.length, 0);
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

test("defaults: shared, cleaned, cookie required", async () => {
  const env = fakeEnv();
  const cookie = await cookieHeader(env);
  assert.equal((await apiCall(env, "defaults", { method: "PUT", body: "{}" })).status, 401);
  const put = await apiCall(env, "defaults", {
    method: "PUT",
    headers: { cookie, "content-type": "application/json" },
    body: JSON.stringify({ ...C, beds_min: 3, email_when_empty: true }),
  });
  assert.equal(put.status, 200);
  const got = await (await apiCall(env, "defaults", { headers: { cookie } })).json();
  assert.equal(got.defaults.beds_min, 3);
  assert.equal("email_when_empty" in got.defaults, false);
});

test("subscribe, confirm, unsubscribe", async (t) => {
  const sent = captureEmail(t);
  const env = fakeEnv();
  const cookie = await cookieHeader(env);
  const sub = (email) =>
    apiCall(env, "subscribe", { method: "POST", headers: { cookie, "content-type": "application/json" }, body: JSON.stringify({ email }) });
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
