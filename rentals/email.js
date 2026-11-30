// The morning digest and the confirmation email, and the one call that sends
// them (Resend). Plain HTML in the site's type: 13px Helvetica, #333, blue
// links, nothing else.
//
// Env: RESEND_API_KEY (required to send), CH_FROM (optional; default
// "Clinton Hill listings <listings@ryanwatt.ca>").

import { TYPE_LABEL, describe, floorLabel, unverified, why } from "./match.js";
import { esc } from "./gate.js";

export const SITE = "https://ryanwatt.ca";
const DEFAULT_FROM = "Clinton Hill listings <listings@ryanwatt.ca>";

export const money = (n) => (typeof n === "number" ? "$" + n.toLocaleString("en-US") : "price unknown");

export function label(l) {
  const unit = String(l.unit || "").replace(/^#/, "");
  return unit ? `${l.address} #${unit}` : l.address;
}

export function telHref(phone) {
  const digits = String(phone || "").replace(/[^\d+]/g, "");
  return digits ? `tel:${digits}` : "";
}

const bedsLabel = (n) => (typeof n === "number" ? (n === 0 ? "studio" : `${n}BR`) : "listing");

// "Clinton Hill: 2 new 2BRs (top: 33 Lefferts Pl #2, $4,650)"
export function digestSubject(items) {
  const n = items.length;
  const beds = [...new Set(items.map((i) => i.listing.beds))];
  const kind = beds.length === 1 ? bedsLabel(beds[0]) : "match";
  const noun = n === 1 ? kind : kind === "studio" ? "studios" : `${kind}s`.replace(/hs$/, "hes");
  const top = items[0].listing;
  return `Clinton Hill: ${n} new ${noun} (top: ${label(top)}, ${money(top.price)})`;
}

const STYLE =
  "font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 13px; line-height: 18px; color: #333;";
const A = 'style="color: #0864c7;"';

function block(item, criteria) {
  const l = item.listing;
  const link = (l.sources && l.sources[0] && l.sources[0].url) || "";
  const name = link ? `<a href="${esc(link)}" ${A}>${esc(label(l))}</a>` : esc(label(l));
  const rent =
    money(l.price) + (typeof l.net_effective === "number" && l.net_effective !== l.price ? ` (net ${money(l.net_effective)})` : "");
  const type = TYPE_LABEL[l.building_type] || TYPE_LABEL.unknown;
  const lines = [
    `<b>${name}</b> ${esc(rent)}. ${esc(type)}, ${esc(floorLabel(l))}. Score ${item.score}.`,
    `Why: ${esc(why(l, criteria))}.`,
  ];
  const missing = unverified(l);
  if (missing.length) lines.push(`Unverified: ${esc(missing.join(", "))}.`);
  const contact = [];
  if (l.contact_phone) contact.push(`<a href="${esc(telHref(l.contact_phone))}" ${A}>${esc(l.contact_phone)}</a>`);
  if (l.contact_name) contact.unshift(esc(l.contact_name));
  if (contact.length) lines.push(`Contact: ${contact.join(", ")}.`);
  return `<p style="margin: 0 0 18px;">${lines.join("<br>")}</p>`;
}

function blockText(item, criteria) {
  const l = item.listing;
  const link = (l.sources && l.sources[0] && l.sources[0].url) || "";
  const lines = [
    `${label(l)}: ${money(l.price)}. ${TYPE_LABEL[l.building_type] || TYPE_LABEL.unknown}, ${floorLabel(l)}. Score ${item.score}.`,
    `Why: ${why(l, criteria)}.`,
  ];
  const missing = unverified(l);
  if (missing.length) lines.push(`Unverified: ${missing.join(", ")}.`);
  if (l.contact_phone) lines.push(`Contact: ${[l.contact_name, l.contact_phone].filter(Boolean).join(", ")}`);
  if (link) lines.push(link);
  return lines.join("\n");
}

// items: [{ listing, score }] sorted best first.
export function renderDigest({ items, criteria, unsubscribeUrl, site = SITE }) {
  const page = `${site}/clinton-hill`;
  const html = `<!doctype html>
<html><body style="${STYLE} margin: 0; padding: 20px;">
${items.map((i) => block(i, criteria)).join("\n")}
<p style="margin: 36px 0 0;"><a href="${esc(page)}" ${A}>All listings</a><br>
Criteria: ${esc(describe(criteria))}.<br>
<a href="${esc(unsubscribeUrl)}" ${A}>Unsubscribe</a></p>
</body></html>`;
  const text = [
    ...items.map((i) => blockText(i, criteria)),
    `All listings: ${page}`,
    `Criteria: ${describe(criteria)}.`,
    `Unsubscribe: ${unsubscribeUrl}`,
  ].join("\n\n");
  return {
    subject: digestSubject(items),
    html,
    text,
    headers: {
      "List-Unsubscribe": `<${unsubscribeUrl}>`,
      "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
    },
  };
}

export function renderConfirm({ confirmUrl }) {
  return {
    subject: "Confirm Clinton Hill listings",
    html: `<!doctype html>
<html><body style="${STYLE} margin: 0; padding: 20px;">
<p style="margin: 0 0 18px;">Someone with the Clinton Hill password asked to send new listings to this address each morning.</p>
<p style="margin: 0 0 18px;"><a href="${esc(confirmUrl)}" ${A}>Confirm</a></p>
<p style="margin: 0;">If that wasn't you, ignore this. Nothing will be sent.</p>
</body></html>`,
    text: `Someone with the Clinton Hill password asked to send new listings to this address each morning.\n\nConfirm: ${confirmUrl}\n\nIf that wasn't you, ignore this. Nothing will be sent.`,
  };
}

// Returns { ok: true, id } or { ok: false, error }. Never throws.
export async function sendEmail(env, to, message, fetchImpl = fetch) {
  if (!env.RESEND_API_KEY) return { ok: false, error: "RESEND_API_KEY is not set" };
  try {
    const res = await fetchImpl("https://api.resend.com/emails", {
      method: "POST",
      headers: { authorization: `Bearer ${env.RESEND_API_KEY}`, "content-type": "application/json" },
      body: JSON.stringify({
        from: env.CH_FROM || DEFAULT_FROM,
        to: [to],
        subject: message.subject,
        html: message.html,
        text: message.text,
        headers: message.headers,
      }),
    });
    if (!res.ok) return { ok: false, error: `Resend ${res.status}: ${(await res.text()).slice(0, 200)}` };
    const body = await res.json().catch(() => ({}));
    return { ok: true, id: body.id || null };
  } catch (err) {
    return { ok: false, error: `Resend unreachable: ${String(err && err.message ? err.message : err).slice(0, 200)}` };
  }
}
