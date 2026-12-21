// /clinton-hill — an unlisted rental search. Open to anyone with the link
// since Dec 2026 (it used to sit behind a shared password). See DECISIONS.md,
// decision 17, and rentals/ for everything else.
//
// Env: CH_COOKIE_SECRET (secret; keys the visitor hash for rate limits);
// CH_DB (D1 binding).

import { html, missingConfig } from "../../rentals/gate.js";
import { renderApp, renderNotConfigured } from "../../rentals/page.js";

export async function onRequestGet({ env }) {
  const missing = missingConfig(env);
  if (missing.length) return html(renderNotConfigured(missing), 503);
  return html(renderApp());
}
