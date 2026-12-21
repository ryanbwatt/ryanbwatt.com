// HTTP helpers for /clinton-hill: responses, secret comparison and the
// per-visitor rate limit on writes. The page has no password since Dec 2026
// (DECISIONS.md, decision 17); anyone with the link can read and write, so
// writes are limited per visitor, keyed by CH_COOKIE_SECRET so no IP is
// stored. (The name is from when it signed the password cookie.)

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
  return ["CH_COOKIE_SECRET"].filter((k) => !env[k]).concat(env.CH_DB ? [] : ["CH_DB binding"]);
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
