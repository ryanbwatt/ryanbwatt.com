// D1 queries for the Clinton Hill search. The database is `clinton-hill`,
// bound as CH_DB; it is separate from the visit log (DB). Listings live only
// here, never in the repository, which is public.

import { SEED, cleanCriteria } from "./match.js";

// Same statements as rentals/schema.sql (a test checks). Created on first
// use, so there is no migration to run by hand.
export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS listings (
  id TEXT PRIMARY KEY,
  address TEXT, unit TEXT, lat REAL, lng REAL,
  price INTEGER, net_effective INTEGER, beds INTEGER, baths REAL, sqft INTEGER,
  building_type TEXT,
  floor TEXT,
  year_built INTEGER,
  south_of_myrtle INTEGER,
  on_park_ave INTEGER,
  light TEXT, ceilings TEXT,
  laundry TEXT,
  dogs TEXT,
  broker_fee TEXT, outdoor TEXT,
  sources TEXT,
  contact_name TEXT, contact_phone TEXT, contact_email TEXT,
  photo_url TEXT, notes TEXT,
  first_seen TEXT, last_seen TEXT, off_market_at TEXT,
  price_history TEXT,
  missed TEXT
)`,
  `CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  started_at TEXT,
  sources TEXT,
  counts TEXT,
  emailed INTEGER
)`,
  `CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT,
  updated_at TEXT
)`,
  `CREATE TABLE IF NOT EXISTS subscribers (
  email TEXT PRIMARY KEY,
  token TEXT,
  confirmed_at TEXT,
  created_at TEXT,
  unsubscribed_at TEXT
)`,
  `CREATE TABLE IF NOT EXISTS sent (
  email TEXT,
  listing_id TEXT,
  sent_at TEXT,
  PRIMARY KEY (email, listing_id)
)`,
  `CREATE TABLE IF NOT EXISTS attempts (
  key TEXT,
  minute TEXT,
  count INTEGER,
  PRIMARY KEY (key, minute)
)`,
];

const COLUMNS = [
  "id", "address", "unit", "lat", "lng", "price", "net_effective", "beds", "baths", "sqft",
  "building_type", "floor", "year_built", "south_of_myrtle", "on_park_ave", "light", "ceilings",
  "laundry", "dogs", "broker_fee", "outdoor", "sources", "contact_name", "contact_phone",
  "contact_email", "photo_url", "notes", "first_seen", "last_seen", "off_market_at",
  "price_history", "missed",
];
const JSON_COLUMNS = ["sources", "price_history", "missed"];

const ready = new WeakSet();

export async function ensureSchema(db) {
  if (ready.has(db)) return;
  await db.batch(SCHEMA.map((sql) => db.prepare(sql)));
  ready.add(db);
}

function parseJson(text, fallback) {
  try {
    return text ? JSON.parse(text) : fallback;
  } catch {
    return fallback;
  }
}

function fromRow(row) {
  const out = { ...row };
  out.sources = parseJson(row.sources, []);
  out.price_history = parseJson(row.price_history, []);
  out.missed = parseJson(row.missed, {});
  return out;
}

export async function loadListings(db) {
  await ensureSchema(db);
  const { results } = await db.prepare("SELECT * FROM listings").all();
  return new Map(results.map((r) => [r.id, fromRow(r)]));
}

export async function writeListings(db, rows) {
  if (!rows.length) return;
  const sql = `INSERT OR REPLACE INTO listings (${COLUMNS.join(", ")})
               VALUES (${COLUMNS.map(() => "?").join(", ")})`;
  const statements = rows.map((r) =>
    db.prepare(sql).bind(
      ...COLUMNS.map((c) => {
        const v = r[c];
        if (JSON_COLUMNS.includes(c)) return JSON.stringify(v ?? (c === "missed" ? {} : []));
        return v === undefined ? null : v;
      }),
    ),
  );
  for (let i = 0; i < statements.length; i += 50) {
    await db.batch(statements.slice(i, i + 50));
  }
}

export async function getRun(db, id) {
  await ensureSchema(db);
  const row = await db.prepare("SELECT * FROM runs WHERE id = ?").bind(id).first();
  return row ? { ...row, sources: parseJson(row.sources, []), counts: parseJson(row.counts, {}) } : null;
}

export async function latestRun(db) {
  await ensureSchema(db);
  const row = await db.prepare("SELECT * FROM runs ORDER BY id DESC LIMIT 1").first();
  return row ? { ...row, sources: parseJson(row.sources, []), counts: parseJson(row.counts, {}) } : null;
}

export async function saveRun(db, run) {
  await db
    .prepare(
      `INSERT INTO runs (id, started_at, sources, counts, emailed) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (id) DO UPDATE SET sources = excluded.sources, counts = excluded.counts,
         emailed = COALESCE(runs.emailed, 0) + excluded.emailed`,
    )
    .bind(run.id, run.started_at, JSON.stringify(run.sources), JSON.stringify(run.counts), run.emailed || 0)
    .run();
}

// The shared defaults, seeded on first read (unless seed: false, for dry runs).
export async function getDefaults(db, { seed = true } = {}) {
  await ensureSchema(db);
  const row = await db.prepare("SELECT value, updated_at FROM settings WHERE key = 'defaults'").first();
  if (row) return { criteria: cleanCriteria(parseJson(row.value, SEED)), updated_at: row.updated_at };
  const criteria = cleanCriteria(SEED);
  if (!seed) return { criteria, updated_at: null };
  await db
    .prepare("INSERT OR IGNORE INTO settings (key, value, updated_at) VALUES ('defaults', ?, NULL)")
    .bind(JSON.stringify(criteria))
    .run();
  return { criteria, updated_at: null };
}

export async function saveDefaults(db, input, now) {
  await ensureSchema(db);
  const criteria = cleanCriteria(input);
  await db
    .prepare(
      `INSERT INTO settings (key, value, updated_at) VALUES ('defaults', ?, ?)
       ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    )
    .bind(JSON.stringify(criteria), now)
    .run();
  return criteria;
}

// --- Subscribers ---------------------------------------------------------

export async function findSubscriber(db, email) {
  await ensureSchema(db);
  return db.prepare("SELECT * FROM subscribers WHERE email = ?").bind(email).first();
}

// New, or re-subscribing after an unsubscribe: a fresh token, unconfirmed.
export async function putPendingSubscriber(db, email, token, now) {
  await ensureSchema(db);
  await db
    .prepare(
      `INSERT INTO subscribers (email, token, confirmed_at, created_at, unsubscribed_at)
       VALUES (?, ?, NULL, ?, NULL)
       ON CONFLICT (email) DO UPDATE SET token = excluded.token, confirmed_at = NULL,
         unsubscribed_at = NULL`,
    )
    .bind(email, token, now)
    .run();
}

export async function confirmSubscriber(db, token, now) {
  await ensureSchema(db);
  const row = await db.prepare("SELECT * FROM subscribers WHERE token = ?").bind(token).first();
  if (!row || row.unsubscribed_at) return null;
  if (!row.confirmed_at) {
    await db.prepare("UPDATE subscribers SET confirmed_at = ? WHERE email = ?").bind(now, row.email).run();
  }
  return row.email;
}

export async function unsubscribe(db, token, now) {
  await ensureSchema(db);
  const row = await db.prepare("SELECT * FROM subscribers WHERE token = ?").bind(token).first();
  if (!row) return null;
  if (!row.unsubscribed_at) {
    await db.prepare("UPDATE subscribers SET unsubscribed_at = ? WHERE email = ?").bind(now, row.email).run();
  }
  return row.email;
}

export async function activeSubscribers(db) {
  await ensureSchema(db);
  const { results } = await db
    .prepare(
      "SELECT email, token FROM subscribers WHERE confirmed_at IS NOT NULL AND unsubscribed_at IS NULL ORDER BY email",
    )
    .all();
  return results;
}

export async function sentTo(db, email) {
  const { results } = await db.prepare("SELECT listing_id FROM sent WHERE email = ?").bind(email).all();
  return new Set(results.map((r) => r.listing_id));
}

export async function recordSent(db, email, ids, now) {
  if (!ids.length) return;
  await db.batch(
    ids.map((id) =>
      db.prepare("INSERT OR IGNORE INTO sent (email, listing_id, sent_at) VALUES (?, ?, ?)").bind(email, id, now),
    ),
  );
}

// --- Wrong-password attempts, per hashed IP per minute -------------------

export async function attemptsThisMinute(db, key, minute) {
  await ensureSchema(db);
  const row = await db
    .prepare("SELECT count FROM attempts WHERE key = ? AND minute = ?")
    .bind(key, minute)
    .first();
  return row ? row.count : 0;
}

export async function addAttempt(db, key, minute) {
  await db.batch([
    db
      .prepare(
        `INSERT INTO attempts (key, minute, count) VALUES (?, ?, 1)
         ON CONFLICT (key, minute) DO UPDATE SET count = count + 1`,
      )
      .bind(key, minute),
    db.prepare("DELETE FROM attempts WHERE minute < ?").bind(minute),
  ]);
}

// An agent's name and phone typed in on the page. Ingest keeps them, since it
// never overwrites a field with an empty one (ingest.js, mergeFields).
export async function setContact(db, id, name, phone) {
  await ensureSchema(db);
  const res = await db
    .prepare("UPDATE listings SET contact_name = COALESCE(?, contact_name), contact_phone = ? WHERE id = ?")
    .bind(name || null, phone, id)
    .run();
  return Boolean((res.meta && res.meta.changes) ?? res.changes);
}
