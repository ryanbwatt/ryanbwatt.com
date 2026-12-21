// What a daily run changes, worked out without touching the database, so the
// same plan serves a real ingest and ?dry_run=1. rentals/db.js applies it.
//
// Off market: a listing not seen in two consecutive successful runs of every
// source it came from. A source that failed (or wasn't reported) never counts
// against its listings.

const TYPES = ["brownstone", "walkup", "elevator", "new_dev", "unknown"];
const FLOORS = ["garden", "basement", "top", "unknown"];
const LAUNDRY = ["in_unit", "building", "none", "unknown"];
const DOGS = ["yes", "no", "unknown"];

const WORDS = [
  [/\bavenue\b/g, "ave"],
  [/\bstreet\b/g, "st"],
  [/\bplace\b/g, "pl"],
  [/\bboulevard\b/g, "blvd"],
  [/\broad\b/g, "rd"],
  [/\bnorth\b/g, "n"],
  [/\bsouth\b/g, "s"],
  [/\beast\b/g, "e"],
  [/\bwest\b/g, "w"],
];

function normalize(text) {
  let s = String(text || "")
    .toLowerCase()
    .replace(/,?\s*brooklyn.*$/, "")
    .replace(/[.,]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  for (const [re, to] of WORDS) s = s.replace(re, to);
  return s;
}

// "113 Gates Avenue", "Apt. #2" -> "113 gates ave|2"
export function listingId(address, unit) {
  const u = String(unit || "")
    .toLowerCase()
    .replace(/\b(apt|apartment|unit|no|suite)\b\.?/g, "")
    .replace(/[#\s.]/g, "");
  return `${normalize(address)}|${u}`;
}

const text = (v, max = 500) => (typeof v === "string" && v.trim() ? v.trim().slice(0, max) : null);
const intOrNull = (v) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Math.round(Number(v)) : null);
const numOrNull = (v) => (Number.isFinite(Number(v)) && v !== null && v !== "" ? Number(v) : null);
const flag = (v) => (v === 1 || v === true ? 1 : v === 0 || v === false ? 0 : null);
const pick = (v, allowed, fallback = "unknown") => (allowed.includes(v) ? v : fallback);

function cleanFloor(v) {
  const s = String(v ?? "").toLowerCase().trim();
  if (FLOORS.includes(s)) return s;
  const n = parseInt(s, 10);
  return Number.isFinite(n) && n >= 1 && n <= 60 ? String(n) : "unknown";
}

// Search results, area indexes and building pages aren't a listing: drop them.
// Tested on host + path only, so a query string can't trip it.
const NOT_LISTING = [
  /^(www\.)?streeteasy\.com\/for-rent\//i,
  /^(www\.)?streeteasy\.com\/building\/[^/]+\/?$/i, // building, no unit
  /^(www\.)?zillow\.com\/(b|apartments)\//i,
  /^(www\.)?renthop\.com\/apartments-for-rent/i,
  /\/rentals(\/|$)/i,
  /\/search(\/|$)/i,
];
export function isListingUrl(url) {
  try {
    const u = new URL(url);
    const path = u.host + u.pathname;
    return !NOT_LISTING.some((re) => re.test(path));
  } catch {
    return false;
  }
}

function cleanSources(v) {
  if (!Array.isArray(v)) return [];
  const out = [];
  for (const s of v) {
    const site = text(s && s.site, 40);
    const url = text(s && s.url, 1000);
    if (!site || !url || !/^https?:\/\//i.test(url) || !isListingUrl(url)) continue;
    const key = site.toLowerCase();
    if (!out.some((o) => o.site === key && o.url === url)) out.push({ site: key, url });
  }
  return out;
}

// One listing from the ingest body, reduced to the columns we keep.
export function cleanListing(raw) {
  const r = raw && typeof raw === "object" ? raw : {};
  const address = text(r.address, 200);
  if (!address) return null;
  const unit = text(r.unit, 40);
  return {
    id: listingId(address, unit),
    address,
    unit,
    lat: numOrNull(r.lat),
    lng: numOrNull(r.lng),
    price: intOrNull(r.price),
    net_effective: intOrNull(r.net_effective),
    beds: intOrNull(r.beds),
    baths: numOrNull(r.baths),
    sqft: intOrNull(r.sqft),
    building_type: pick(r.building_type, TYPES),
    floor: cleanFloor(r.floor),
    year_built: intOrNull(r.year_built),
    south_of_myrtle: flag(r.south_of_myrtle),
    on_park_ave: flag(r.on_park_ave),
    light: text(r.light),
    ceilings: text(r.ceilings),
    laundry: pick(r.laundry, LAUNDRY),
    dogs: pick(r.dogs, DOGS),
    broker_fee: text(r.broker_fee, 120),
    outdoor: text(r.outdoor, 200),
    sources: cleanSources(r.sources),
    contact_name: text(r.contact_name, 120),
    contact_phone: text(r.contact_phone, 40),
    contact_email: text(r.contact_email, 200),
    photo_url: /^https:\/\//i.test(r.photo_url || "") ? text(r.photo_url, 1000) : null,
    notes: text(r.notes, 1000),
  };
}

// The body of POST /api/ingest, checked. Returns { ok, run, error }.
export function parseRun(body) {
  if (!body || typeof body !== "object") return { ok: false, error: "body must be JSON" };
  const runId = String(body.run_id || "");
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?(\.\d+)?Z$/.test(runId)) {
    return { ok: false, error: "run_id must be an ISO UTC time, e.g. 2026-11-30T11:30:00Z" };
  }
  const sources = {};
  for (const [k, v] of Object.entries(body.sources || {})) {
    sources[String(k).toLowerCase().slice(0, 40)] = String(v).slice(0, 200);
  }
  if (!Object.keys(sources).length) return { ok: false, error: "sources is empty" };
  if (!Array.isArray(body.listings)) return { ok: false, error: "listings must be an array" };

  // The run may already have merged duplicates; merge anything left.
  const byId = new Map();
  let skipped = 0;
  for (const raw of body.listings) {
    const l = cleanListing(raw);
    if (!l) {
      skipped++;
      continue;
    }
    const prev = byId.get(l.id);
    byId.set(l.id, prev ? mergeFields(prev, l) : l);
  }
  return { ok: true, run: { run_id: runId, sources, listings: [...byId.values()], skipped } };
}

const okSource = (status) => /^ok\b/i.test(String(status || ""));

// Newer known values win; unknowns never overwrite what was known.
function mergeFields(old, fresh) {
  const out = { ...old };
  for (const [k, v] of Object.entries(fresh)) {
    if (k === "sources") continue;
    if (v === null || v === undefined || v === "unknown") continue;
    out[k] = v;
  }
  const sources = (old.sources || []).filter((s) => isListingUrl(s.url));
  for (const s of fresh.sources || []) {
    if (!sources.some((o) => o.site === s.site && o.url === s.url)) sources.push(s);
  }
  out.sources = sources;
  return out;
}

// existing: Map id -> stored listing (JSON columns parsed).
// repeat: this run_id was already ingested; refresh fields but don't count
// misses again.
export function planIngest(existing, run, { repeat = false } = {}) {
  const now = run.run_id;
  const day = now.slice(0, 10);
  const seen = new Set();
  const rows = [];
  let added = 0;
  let updated = 0;

  for (const l of run.listings) {
    seen.add(l.id);
    const old = existing.get(l.id);
    if (!old) {
      added++;
      rows.push({
        ...l,
        first_seen: now,
        last_seen: now,
        off_market_at: null,
        missed: {},
        price_history: l.price === null ? [] : [{ date: day, price: l.price }],
      });
      continue;
    }
    if (old.first_seen === now) added++;
    else updated++;
    const merged = mergeFields(old, l);
    const history = [...(old.price_history || [])];
    const last = history.length ? history[history.length - 1].price : null;
    if (l.price !== null && l.price !== last) history.push({ date: day, price: l.price });
    rows.push({
      ...merged,
      first_seen: old.first_seen,
      last_seen: now,
      off_market_at: null,
      missed: {},
      price_history: history,
    });
  }

  let offMarket = 0;
  if (!repeat) {
    for (const old of existing.values()) {
      if (seen.has(old.id) || old.off_market_at) continue;
      const missed = { ...(old.missed || {}) };
      // No sources left (their links were search pages): count misses
      // against every site this run read, so it can still go off market.
      const own = [...new Set((old.sources || []).map((s) => s.site))];
      const sites = own.length ? own : Object.keys(run.sources).filter((s) => okSource(run.sources[s]));
      let changed = false;
      for (const site of sites) {
        if (okSource(run.sources[site])) {
          missed[site] = (missed[site] || 0) + 1;
          changed = true;
        }
      }
      if (!changed) continue;
      const gone = sites.length > 0 && sites.every((s) => (missed[s] || 0) >= 2);
      if (gone) offMarket++;
      rows.push({ ...old, missed, off_market_at: gone ? now : null });
    }
  }

  const sourceList = Object.entries(run.sources).map(([site, status]) => ({
    site,
    status,
    ok: okSource(status),
  }));
  return {
    rows,
    counts: { new: added, updated, off_market: offMarket, skipped: run.skipped || 0 },
    sources: sourceList,
  };
}

// The price before today's drop, or null when the price didn't fall today.
export function priceDrop(listing, day) {
  const h = listing.price_history || [];
  if (h.length < 2) return null;
  const [prev, last] = h.slice(-2);
  return last.date === day && last.price < prev.price ? prev.price : null;
}

// Myrtle Ave from Flatbush Ave Ext to Classon Ave, west to east, from the
// Census geocoder (100, 300, 450, 550 Myrtle Ave).
// ponytail: four points, right for Fort Greene and Clinton Hill only; east of
// Classon the last segment is extended.
//
// West of Flatbush Ave Ext there is no Myrtle to be south of, so the rule
// stops meaning anything there. Brooklyn Heights, Downtown and Boerum Hill
// (below MYRTLE_WEST_NORTH) count as south; DUMBO and Vinegar Hill, above it,
// count as north. Brooklyn Heights joined the search in Dec 2026.
const MYRTLE_WEST_NORTH = 40.7015;
const MYRTLE = [
  [-73.9829, 40.6936],
  [-73.9738, 40.6932],
  [-73.9674, 40.6932],
  [-73.9619, 40.6938],
];

// 1 south of Myrtle, 0 north, null when the point is unknown.
export function southOfMyrtle(lat, lng) {
  if (typeof lat !== "number" || typeof lng !== "number") return null;
  if (lng < MYRTLE[0][0]) return lat < MYRTLE_WEST_NORTH ? 1 : 0;
  let i = 0;
  while (i < MYRTLE.length - 2 && lng > MYRTLE[i + 1][0]) i++;
  const [[x1, y1], [x2, y2]] = [MYRTLE[i], MYRTLE[i + 1]];
  const line = y1 + ((lng - x1) * (y2 - y1)) / (x2 - x1);
  return lat < line ? 1 : 0;
}
