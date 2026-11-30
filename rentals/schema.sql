-- D1 database `clinton-hill`, bound as CH_DB. rentals/db.js creates these on
-- first use, so there is nothing to run by hand; this file is the readable
-- copy, and a test keeps the two identical. Schema changes may only add
-- columns or tables.

CREATE TABLE IF NOT EXISTS listings (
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
);

CREATE TABLE IF NOT EXISTS runs (
  id TEXT PRIMARY KEY,
  started_at TEXT,
  sources TEXT,
  counts TEXT,
  emailed INTEGER
);

CREATE TABLE IF NOT EXISTS settings (
  key TEXT PRIMARY KEY,
  value TEXT,
  updated_at TEXT
);

CREATE TABLE IF NOT EXISTS subscribers (
  email TEXT PRIMARY KEY,
  token TEXT,
  confirmed_at TEXT,
  created_at TEXT,
  unsubscribed_at TEXT
);

CREATE TABLE IF NOT EXISTS sent (
  email TEXT,
  listing_id TEXT,
  sent_at TEXT,
  PRIMARY KEY (email, listing_id)
);

CREATE TABLE IF NOT EXISTS attempts (
  key TEXT,
  minute TEXT,
  count INTEGER,
  PRIMARY KEY (key, minute)
);
