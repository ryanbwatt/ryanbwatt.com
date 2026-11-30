// What the API endpoints do, kept out of functions/ so the tests can call it
// with a fake D1 and a fake fetch.

import {
  activeSubscribers,
  getDefaults,
  getRun,
  latestRun,
  loadListings,
  recordSent,
  saveRun,
  sentTo,
  writeListings,
} from "./db.js";
import { renderDigest, sendEmail, SITE } from "./email.js";
import { parseRun, planIngest } from "./ingest.js";
import { matches, score } from "./match.js";

const siteOf = (env) => (env.CH_SITE || SITE).replace(/\/$/, "");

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
  const fresh = [...after.values()]
    .filter((l) => l.first_seen === run.run_id && !l.off_market_at && matches(l, criteria))
    .map((listing) => ({ listing, score: score(listing, criteria) }))
    .sort((a, b) => b.score - a.score || (a.listing.price ?? 1e9) - (b.listing.price ?? 1e9));

  const subscribers = await activeSubscribers(db);
  const counts = { ...plan.counts, matched_new: fresh.length };

  if (dryRun) {
    const preview = fresh.length
      ? renderDigest({ items: fresh, criteria, unsubscribeUrl: unsubscribeUrl(env, "PREVIEW"), site: siteOf(env) })
      : null;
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

  await writeListings(db, plan.rows);

  // One digest per subscriber, never repeating a listing they already got.
  // Retrying a run is safe: the `sent` table is the guard, not the run id.
  let emailed = 0;
  const errors = [];
  for (const sub of subscribers) {
    const already = await sentTo(db, sub.email);
    const items = fresh.filter((i) => !already.has(i.listing.id));
    if (!items.length) continue;
    const message = renderDigest({
      items,
      criteria,
      unsubscribeUrl: unsubscribeUrl(env, sub.token),
      site: siteOf(env),
    });
    const sent = await sendEmail(env, sub.email, message, fetchImpl);
    if (sent.ok) {
      await recordSent(db, sub.email, items.map((i) => i.listing.id), run.run_id);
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
    defaults: defaults.criteria,
    defaults_updated_at: defaults.updated_at,
    now: new Date(now).toISOString(),
  };
}
