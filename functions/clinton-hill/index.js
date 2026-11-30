// /clinton-hill — an unlisted rental search, behind a shared password.
// GET shows the password form, or the app if the cookie is valid. POST checks
// the password and sets the cookie. See DECISIONS.md, decision 17, and
// rentals/ for everything else.
//
// Env: CH_PASSWORD, CH_COOKIE_SECRET (secrets); CH_DB (D1 binding).

import { addAttempt, attemptsThisMinute } from "../../rentals/db.js";
import { hasValidCookie, html, makeCookie, minuteOf, missingConfig, sameSecret, visitorKey } from "../../rentals/gate.js";
import { renderApp, renderGate, renderNotConfigured } from "../../rentals/page.js";

const LIMIT = 10; // wrong passwords per minute per visitor

export async function onRequestGet({ request, env }) {
  const missing = missingConfig(env);
  if (missing.length) return html(renderNotConfigured(missing), 503);
  if (await hasValidCookie(request, env.CH_COOKIE_SECRET)) return html(renderApp());
  return html(renderGate());
}

export async function onRequestPost({ request, env }) {
  const missing = missingConfig(env);
  if (missing.length) return html(renderNotConfigured(missing), 503);

  const key = await visitorKey(request, env.CH_COOKIE_SECRET);
  const minute = minuteOf();
  if ((await attemptsThisMinute(env.CH_DB, key, minute)) >= LIMIT) {
    return html(renderGate("Too many tries. Wait a minute."), 429);
  }

  let password = "";
  try {
    password = String((await request.formData()).get("password") || "");
  } catch {
    // Not a form post; treat as a wrong password.
  }
  if (!(await sameSecret(password, env.CH_PASSWORD))) {
    await addAttempt(env.CH_DB, key, minute);
    return html(renderGate("Wrong password."), 401);
  }
  return new Response(null, {
    status: 303,
    headers: {
      location: "/clinton-hill",
      "set-cookie": await makeCookie(env.CH_COOKIE_SECRET),
      "cache-control": "no-store",
      "x-robots-tag": "noindex, nofollow",
    },
  });
}
