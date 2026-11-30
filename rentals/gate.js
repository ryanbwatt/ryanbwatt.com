// The password gate for /clinton-hill. The password is the slug, so this is
// a speed bump against strangers and crawlers, not security (DECISIONS.md,
// decision 17). What it does guarantee: the cookie can't be forged without
// CH_COOKIE_SECRET, and nothing is served without it.
//
// Cookie: ch=<expiry ms>.<HMAC-SHA256(expiry, CH_COOKIE_SECRET) hex>

export const COOKIE = "ch";
export const MAX_AGE = 2592000; // 30 days, seconds

const enc = new TextEncoder();

export async function hmacHex(secret, message) {
  const key = await crypto.subtle.importKey("raw", enc.encode(secret), { name: "HMAC", hash: "SHA-256" }, false, [
    "sign",
  ]);
  const sig = await crypto.subtle.sign("HMAC", key, enc.encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, "0")).join("");
}

async function sha256(text) {
  return new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(String(text))));
}

// Compares digests, so neither length nor content leaks through timing.
export async function sameSecret(given, expected) {
  if (!expected) return false;
  const a = await sha256(given ?? "");
  const b = await sha256(expected);
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a[i] ^ b[i];
  return diff === 0;
}

export async function makeCookie(secret, now = Date.now()) {
  const expiry = now + MAX_AGE * 1000;
  const value = `${expiry}.${await hmacHex(secret, String(expiry))}`;
  return `${COOKIE}=${value}; HttpOnly; Secure; SameSite=Lax; Path=/clinton-hill; Max-Age=${MAX_AGE}`;
}

function cookieValue(request) {
  const header = request.headers.get("cookie") || "";
  const m = header.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  return m ? m[1] : "";
}

export async function hasValidCookie(request, secret, now = Date.now()) {
  if (!secret) return false;
  const value = cookieValue(request);
  const m = value.match(/^(\d{10,16})\.([0-9a-f]{64})$/);
  if (!m) return false;
  if (Number(m[1]) < now) return false;
  return sameSecret(m[2], await hmacHex(secret, m[1]));
}

// A per-visitor key for rate limiting that never stores the IP itself.
export async function visitorKey(request, secret) {
  const ip = request.headers.get("cf-connecting-ip") || "";
  return (await hmacHex(secret, `attempt|${ip}`)).slice(0, 24);
}

export function minuteOf(now = Date.now()) {
  return new Date(now).toISOString().slice(0, 16);
}

// The secrets the page needs before it will serve anything.
export function missingConfig(env) {
  return ["CH_PASSWORD", "CH_COOKIE_SECRET"].filter((k) => !env[k]).concat(env.CH_DB ? [] : ["CH_DB binding"]);
}

const BASE_HEADERS = {
  "cache-control": "no-store",
  "x-robots-tag": "noindex, nofollow",
  "referrer-policy": "same-origin",
};

export function html(body, status = 200, extra = {}) {
  return new Response(body, {
    status,
    headers: { ...BASE_HEADERS, "content-type": "text/html; charset=utf-8", ...extra },
  });
}

export function json(data, status = 200, extra = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...BASE_HEADERS, "content-type": "application/json; charset=utf-8", ...extra },
  });
}

export function esc(value) {
  return String(value ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
}
