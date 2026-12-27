// /clinton-hill/api/* — JSON for the page, the shared defaults, email
// subscriptions, and the daily ingest. Open since Dec 2026 (no password):
// ingest needs its bearer token, confirm and unsubscribe their own tokens,
// and the writes anyone can make (defaults, contact, subscribe) are limited
// per visitor.
//
// Env: CH_COOKIE_SECRET, CH_INGEST_TOKEN, RESEND_API_KEY
// (secrets); CH_DB (D1 binding); optional CH_FROM, CH_SITE.

import {
  addAttempt,
  attemptsThisMinute,
  confirmSubscriber,
  findSubscriber,
  getDefaults,
  putPendingSubscriber,
  setContact,
  unsubscribe,
} from "../../../rentals/db.js";
import { renderConfirm, sendEmail } from "../../../rentals/email.js";
import { html, json, minuteOf, missingConfig, sameSecret, visitorKey } from "../../../rentals/gate.js";
import { renderMessage } from "../../../rentals/page.js";
import { confirmUrl, ingest, listingsPayload, publicCriteria, saveSharedDefaults } from "../../../rentals/service.js";

// 10–15 digits, with the usual separators.
const PHONE = /^\+?[\d\s().-]{10,24}$/;
const EMAIL = /^[^\s@<>"]{1,64}@[^\s@<>"]{1,190}\.[a-z]{2,}$/i;

// Writes per visitor per minute. Subscribe sends an email, so it gets less.
const WRITE_LIMIT = 20;
const SUBSCRIBE_LIMIT = 3;

function token() {
  return [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function body(request) {
  try {
    return await request.json();
  } catch {
    return null;
  }
}

export async function onRequest(context) {
  const { request, env, params } = context;
  const route = (Array.isArray(params.path) ? params.path : [params.path || ""]).join("/");
  const method = request.method;
  const url = new URL(request.url);
  const now = new Date().toISOString();

  const missing = missingConfig(env);
  if (missing.length) return json({ error: `not configured: ${missing.join(", ")}` }, 503);

  // --- Routes with their own credentials --------------------------------

  if (route === "ingest") {
    if (method !== "POST") return json({ error: "POST only" }, 405);
    if (!env.CH_INGEST_TOKEN) return json({ error: "CH_INGEST_TOKEN is not set" }, 503);
    const auth = request.headers.get("authorization") || "";
    const given = auth.startsWith("Bearer ") ? auth.slice(7) : "";
    if (!(await sameSecret(given, env.CH_INGEST_TOKEN))) return json({ error: "bad token" }, 401);
    const result = await ingest(env, await body(request), { dryRun: url.searchParams.get("dry_run") === "1" });
    return json(result.body, result.status);
  }

  if (route === "confirm") {
    const t = url.searchParams.get("t") || "";
    const email = t ? await confirmSubscriber(env.CH_DB, t, now) : null;
    return email
      ? html(renderMessage("Confirmed", `Confirmed. New matches go to ${email} each morning.`))
      : html(renderMessage("Not found", "That link is not valid any more.", "warn"), 404);
  }

  if (route === "unsubscribe") {
    // GET from the email's link, POST from mail apps' one-click button
    // (List-Unsubscribe-Post). Both work without the password.
    if (method !== "GET" && method !== "POST") return json({ error: "GET or POST" }, 405);
    const t = url.searchParams.get("t") || "";
    const email = t ? await unsubscribe(env.CH_DB, t, now) : null;
    if (method === "POST") return json({ ok: Boolean(email) }, email ? 200 : 404);
    return email
      ? html(renderMessage("Unsubscribed", `Unsubscribed. Nothing more will go to ${email}.`))
      : html(renderMessage("Not found", "That link is not valid any more.", "warn"), 404);
  }

  // --- Open routes; writes are limited per visitor ------------------------

  const isWrite = method !== "GET" && method !== "HEAD";
  if (isWrite) {
    const minute = minuteOf();
    const limit = route === "subscribe" ? SUBSCRIBE_LIMIT : WRITE_LIMIT;
    const key = `${route}|${await visitorKey(request, env.CH_COOKIE_SECRET)}`;
    if ((await attemptsThisMinute(env.CH_DB, key, minute)) >= limit) {
      return json({ error: "Too many changes. Wait a minute." }, 429);
    }
    await addAttempt(env.CH_DB, key, minute);
  }

  if (route === "listings" && method === "GET") {
    return json(await listingsPayload(env));
  }

  if (route === "defaults") {
    if (method === "GET") {
      const d = await getDefaults(env.CH_DB);
      return json({ defaults: publicCriteria(d.criteria), updated_at: d.updated_at });
    }
    if (method === "PUT") {
      const input = await body(request);
      if (!input || typeof input !== "object") return json({ error: "body must be JSON" }, 400);
      return json({ defaults: await saveSharedDefaults(env.CH_DB, input, now), updated_at: now });
    }
    return json({ error: "GET or PUT" }, 405);
  }

  if (route === "contact" && method === "POST") {
    const input = await body(request);
    const id = String((input && input.id) || "").slice(0, 300);
    const phone = String((input && input.phone) || "").trim().slice(0, 40);
    const name = String((input && input.name) || "").trim().slice(0, 120);
    if (!id) return json({ error: "id is required" }, 400);
    if (!PHONE.test(phone) || phone.replace(/\D/g, "").length < 10) return json({ error: "That doesn't look like a phone number." }, 400);
    const ok = await setContact(env.CH_DB, id, name, phone);
    return ok ? json({ ok: true, contact_phone: phone, contact_name: name || null }) : json({ error: "listing not found" }, 404);
  }

  if (route === "subscribe" && method === "POST") {
    const input = await body(request);
    const email = String((input && input.email) || "").trim().toLowerCase();
    if (!EMAIL.test(email)) return json({ error: "That doesn't look like an email address." }, 400);
    const existing = await findSubscriber(env.CH_DB, email);
    if (existing && existing.confirmed_at && !existing.unsubscribed_at) {
      return json({ message: "Already subscribed." });
    }
    const t = existing && !existing.unsubscribed_at ? existing.token : token();
    await putPendingSubscriber(env.CH_DB, email, t, now);
    const sent = await sendEmail(env, email, renderConfirm({ confirmUrl: confirmUrl(env, t) }));
    if (!sent.ok) return json({ error: `Could not send the confirmation: ${sent.error}` }, 502);
    return json({ message: "Check your inbox to confirm." });
  }

  return json({ error: "not found" }, 404);
}
