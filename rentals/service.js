// What the API endpoints do, kept out of functions/ so the tests can call it
// with a fake D1 and a fake fetch.

import {
  activeSubscribers,
  getDefaults,
  getRun,
  saveDefaults,
  latestRun,
  loadListings,
  recordSent,
  saveRun,
  sentTo,
  writeListings,
} from "./db.js";
import { renderDigest, sendEmail, SITE } from "./email.js";
import { listingId, parseRun, planIngest, priceDrop, southOfMyrtle } from "./ingest.js";
import { bedRank, failures, matches, score, SEED } from "./match.js";

const siteOf = (env) => (env.CH_SITE || SITE).replace(/\/$/, "");

const TOP_MAX = 5;
const CLOSE_MAX = 3;
const DROPS_MAX = 3;
// ponytail: Pages Functions allow 50 outbound calls a request on the free plan; geocodes past this wait for the next run.
const GEOCODE_MAX = 40;

const dropKey = (l) => `${l.id}|drop:${l.price}`;
const hasPoint = (l) => typeof l.lat === "number" && typeof l.lng === "number";

// { lat, lng } from the US Census geocoder, or null. Never throws.
export async function geocode(address, fetchImpl = fetch) {
  const q = /brooklyn/i.test(address) ? address : `${address}, Brooklyn, NY`;
  const url =
    "https://geocoding.geo.census.gov/geocoder/locations/onelineaddress" +
    `?benchmark=Public_AR_Current&format=json&address=${encodeURIComponent(q)}`;
  try {
    const res = await fetchImpl(url, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const c = (await res.json())?.result?.addressMatches?.[0]?.coordinates;
    return c && typeof c.x === "number" && typeof c.y === "number" ? { lat: c.y, lng: c.x } : null;
  } catch {
    return null;
  }
}

// Fills lat/lng and south_of_myrtle on active listings that lack them, and
// returns the changed copies. Addresses already placed (another unit in the
// building, or an earlier run) are reused, not looked up again. A failed
// lookup leaves the listing as it was; the next run tries again.
async function locate(listings, fetchImpl) {
  const key = (l) => listingId(l.address, "");
  const known = new Map();
  for (const l of listings) if (hasPoint(l)) known.set(key(l), { lat: l.lat, lng: l.lng });
  const active = listings.filter((l) => !l.off_market_at);
  const lookups = new Map();
  for (const l of active) if (!hasPoint(l) && !known.has(key(l))) lookups.set(key(l), l.address);
  await Promise.all(
    [...lookups].slice(0, GEOCODE_MAX).map(async ([k, address]) => {
      const point = await geocode(address, fetchImpl);
      if (point) known.set(k, point);
    }),
  );
  const rows = [];
  let geocoded = 0;
  for (const l of active) {
    const point = hasPoint(l) ? null : known.get(key(l));
    const next = { ...l, ...point };
    next.south_of_myrtle ??= southOfMyrtle(next.lat, next.lng);
    if (point) geocoded++;
    if (point || next.south_of_myrtle !== (l.south_of_myrtle ?? null)) rows.push(next);
  }
  return { rows, geocoded };
}

export function unsubscribeUrl(env, token) {
  return `${siteOf(env)}/clinton-hill/api/unsubscribe?t=${encodeURIComponent(token)}`;
}

export function confirmUrl(env, token) {
  return `${siteOf(env)}/clinton-hill/api/confirm?t=${encodeURIComponent(token)}`;
}

// POST /clinton-hill/api/ingest. Returns { status, body }.
export async function ingest(env, body, { dryRun = false, fetchImpl = fetch } = {}) {
  const parsed = parseRun(body);
  if (!parsed.ok) return { status: 400, body: { error: parsed.error } };
  const run = parsed.run;
  const db = env.CH_DB;

  const existing = await loadListings(db);
  const prior = await getRun(db, run.run_id);
  const plan = planIngest(existing, run, { repeat: Boolean(prior) });
  const { criteria } = await getDefaults(db, { seed: !dryRun });

  const after = new Map(existing);
  for (const row of plan.rows) after.set(row.id, row);
  const toWrite = new Map(plan.rows.map((r) => [r.id, r]));
  const located = await locate([...after.values()], fetchImpl);
  for (const row of located.rows) {
    after.set(row.id, row);
    toWrite.set(row.id, row);
  }

  const active = [...after.values()].filter((l) => !l.off_market_at);
  const isNew = (l) => l.first_seen === run.run_id;
  const rank = (list) =>
    list
      .map((listing) => ({ listing, score: score(listing, criteria) }))
      .sort((a, b) => bedRank(a.listing) - bedRank(b.listing) || b.score - a.score || (a.listing.price ?? 1e9) - (b.listing.price ?? 1e9));
  const fresh = rank(active.filter((l) => isNew(l) && matches(l, criteria)));
  const close = rank(active.filter((l) => isNew(l) && failures(l, criteria).length === 1)).map((i) => ({
    ...i,
    miss: failures(i.listing, criteria)[0],
  }));
  const drops = active
    .map((listing) => ({ listing, from: priceDrop(listing, run.run_id.slice(0, 10)) }))
    .filter((d) => d.from !== null);

  const subscribers = await activeSubscribers(db);
  const counts = {
    ...plan.counts,
    geocoded: located.geocoded,
    matched_new: fresh.length,
    close_new: close.length,
    price_drops: drops.length,
  };
  const digest = (top, near, down, token) =>
    renderDigest({
      top: top.slice(0, TOP_MAX),
      total: top.length,
      close: near.slice(0, CLOSE_MAX),
      drops: down.slice(0, DROPS_MAX),
      criteria,
      unsubscribeUrl: unsubscribeUrl(env, token),
      site: siteOf(env),
    });

  if (dryRun) {
    const preview = fresh.length || close.length || drops.length ? digest(fresh, close, drops, "PREVIEW") : null;
    return {
      status: 200,
      body: {
        ...counts,
        emailed: 0,
        dry_run: true,
        repeat: Boolean(prior),
        subscribers: subscribers.length,
        email: preview && { subject: preview.subject, html: preview.html, text: preview.text },
      },
    };
  }

  await writeListings(db, [...toWrite.values()]);

  // One digest per subscriber, only when a section has something. A listing
  // goes out in Top or Close calls once per subscriber; a price drop repeats
  // it once per drop (keyed by the new price). Retrying a run is safe: the
  // `sent` table is the guard, not the run id.
  let emailed = 0;
  const errors = [];
  for (const sub of subscribers) {
    const already = await sentTo(db, sub.email);
    const top = fresh.filter((i) => !already.has(i.listing.id));
    const near = close.filter((i) => !already.has(i.listing.id)).slice(0, CLOSE_MAX);
    const down = drops
      .filter((d) => already.has(d.listing.id) && !already.has(dropKey(d.listing)))
      .slice(0, DROPS_MAX);
    if (!top.length && !near.length && !down.length) continue;
    const message = digest(top, near, down, sub.token);
    const sent = await sendEmail(env, sub.email, message, fetchImpl);
    if (sent.ok) {
      const ids = [
        ...top.slice(0, TOP_MAX).map((i) => i.listing.id),
        ...near.map((i) => i.listing.id),
        ...down.map((d) => dropKey(d.listing)),
      ];
      await recordSent(db, sub.email, ids, run.run_id);
      emailed++;
    } else {
      errors.push(`${sub.email}: ${sent.error}`);
    }
  }

  await saveRun(db, {
    id: run.run_id,
    started_at: run.run_id,
    sources: plan.sources,
    counts: { ...counts, email_errors: errors.length },
    emailed,
  });

  const out = { ...counts, emailed, repeat: Boolean(prior) };
  if (errors.length) out.email_errors = errors;
  return { status: errors.length ? 502 : 200, body: out };
}

// Anchors named in SEED are public places and go to the browser. Any other
// anchor, such as a home address typed in on the page, stays on the server
// since the page lost its password (Dec 2026): the email's distance filter
// and score use it, the page never sees it. A private anchor is changed by
// saving one with the same name, and removed in D1.
const PUBLIC_ANCHORS = new Set(SEED.anchors.map((a) => a.name));

export function publicCriteria(criteria) {
  return { ...criteria, anchors: criteria.anchors.filter((a) => PUBLIC_ANCHORS.has(a.name)) };
}

// PUT /clinton-hill/api/defaults. Keeps the stored private anchors, which the
// page never had, and returns what the page may see.
export async function saveSharedDefaults(db, input, now) {
  const stored = (await getDefaults(db)).criteria;
  const given = input && Array.isArray(input.anchors) ? input.anchors : [];
  const names = new Set(given.map((a) => String((a && a.name) || "").trim()));
  const kept = stored.anchors.filter((a) => !PUBLIC_ANCHORS.has(a.name) && !names.has(a.name));
  return publicCriteria(await saveDefaults(db, { ...input, anchors: [...kept, ...given] }, now));
}

const publicListing = (l) => {
  const { missed, ...rest } = l;
  return rest;
};

// GET /clinton-hill/api/listings
export async function listingsPayload(env, now = Date.now()) {
  const db = env.CH_DB;
  const [all, run, defaults] = await Promise.all([loadListings(db), latestRun(db), getDefaults(db)]);
  const cutoff = new Date(now - 60 * 86400000).toISOString();
  const listings = [];
  const offMarket = [];
  for (const l of all.values()) {
    if (!l.off_market_at) listings.push(publicListing(l));
    else if (l.off_market_at >= cutoff) offMarket.push(publicListing(l));
  }
  offMarket.sort((a, b) => (b.off_market_at > a.off_market_at ? 1 : -1));
  return {
    listings,
    off_market: offMarket,
    run: run && { id: run.id, sources: run.sources, counts: run.counts },
    defaults: publicCriteria(defaults.criteria),
    defaults_updated_at: defaults.updated_at,
    now: new Date(now).toISOString(),
  };
}
