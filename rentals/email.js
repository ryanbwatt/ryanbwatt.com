// The morning digest and the confirmation email, and the one call that sends
// them (Resend). Plain HTML in the site's type: 13px Helvetica, #333, blue
// links, nothing else.
//
// Env: RESEND_API_KEY (required to send), CH_FROM (optional; default
// "Clinton Hill listings <listings@ryanwatt.ca>").

import { TYPE_LABEL, describe, floorLabel, nearestAnchor, unverified, why } from "./match.js";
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
const plural = (n, word) => `${n} ${word}${n === 1 ? "" : "s"}`;
const firstUrl = (l) => (l.sources && l.sources[0] && l.sources[0].url) || "";

// Subject for whichever section leads:
// "Clinton Hill: 3 new 2BRs – top: 33 Lefferts Pl, $5,450"
// "Clinton Hill: 2 close calls – top: 1 Clifton Pl, $5,200"
// "Clinton Hill: 1 price drop – 33 Lefferts Pl, $5,800 → $5,450"
export function digestSubject({ top = [], total = top.length, close = [], drops = [] }) {
  if (top.length) {
    const beds = [...new Set(top.map((i) => i.listing.beds))];
    const kind = beds.length === 1 ? bedsLabel(beds[0]) : "match";
    const noun = total === 1 ? kind : kind === "studio" ? "studios" : `${kind}s`.replace(/hs$/, "hes");
    const l = top[0].listing;
    return `Clinton Hill: ${total} new ${noun} – top: ${label(l)}, ${money(l.price)}`;
  }
  if (close.length) {
    const l = close[0].listing;
    return `Clinton Hill: ${plural(close.length, "close call")} – top: ${label(l)}, ${money(l.price)}`;
  }
  const d = drops[0];
  return `Clinton Hill: ${plural(drops.length, "price drop")} – ${label(d.listing)}, ${money(d.from)} → ${money(d.listing.price)}`;
}

// The one rule a close call misses, in plain words.
export function missLabel(code, l, criteria) {
  switch (code) {
    case "beds":
      return typeof l.beds === "number" ? plural(l.beds, "bed") : "beds unknown";
    case "price":
      return typeof l.price === "number" ? "outside the price range" : "price unknown";
    case "type":
      return (TYPE_LABEL[l.building_type] || TYPE_LABEL.unknown).toLowerCase();
    case "new_dev":
      return "new development";
    case "basement":
      return "basement";
    case "park_ave":
      return "on Park Ave";
    case "myrtle":
      return l.south_of_myrtle === 0 ? "north of Myrtle" : "side of Myrtle unknown";
    case "dogs":
      return l.dogs === "no" ? "no dogs" : "dogs not stated";
    case "laundry":
      return "laundry";
    case "distance": {
      const near = nearestAnchor(l, criteria);
      return near ? `${near.miles.toFixed(1)} mi from ${near.name}` : "too far";
    }
    default:
      return code;
  }
}

const STYLE =
  "font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; font-size: 13px; line-height: 18px; color: #333;";
const A = 'style="color: #0864c7;"';
const BUTTON =
  'style="display: inline-block; padding: 6px 12px; margin: 0 8px 0 0; border: 1px solid #0864c7; color: #0864c7; text-decoration: none;"';

function rentText(l) {
  const net = typeof l.net_effective === "number" && l.net_effective !== l.price ? ` (net ${money(l.net_effective)})` : "";
  return money(l.price) + net;
}

function facts(l) {
  const rooms = [typeof l.beds === "number" && bedsLabel(l.beds), typeof l.baths === "number" && `${l.baths} bath`];
  return [
    rentText(l),
    rooms.filter(Boolean).join(", "),
    typeof l.sqft === "number" && `${l.sqft.toLocaleString("en-US")} sq ft`,
    TYPE_LABEL[l.building_type] || TYPE_LABEL.unknown,
    floorLabel(l),
  ]
    .filter(Boolean)
    .join(" · ");
}

function where(l, criteria) {
  const near = nearestAnchor(l, criteria);
  return near ? `${near.miles.toFixed(1)} mi from ${near.name}` : "location unverified";
}

// "location" is already said by where().
const missing = (l) => unverified(l).filter((x) => x !== "location");

// One listing as a bordered card. Tables, because Gmail and Apple Mail agree on them.
function card(item, criteria) {
  const l = item.listing;
  const link = firstUrl(l);
  const name = link ? `<a href="${esc(link)}" ${A}>${esc(label(l))}</a>` : esc(label(l));
  const photo = l.photo_url
    ? `<img src="${esc(l.photo_url)}" width="566" alt="${esc(label(l))}" style="display: block; width: 100%; max-width: 566px; height: auto; border: 0; margin: 0 0 12px;">`
    : "";
  const lines = [`<b>${name}</b>`, esc(facts(l)), esc(where(l, criteria)), `Why: ${esc(why(l, criteria))}.`];
  if (missing(l).length) lines.push(`Unverified: ${esc(missing(l).join(", "))}.`);
  const buttons = [];
  if (link) buttons.push(`<a href="${esc(link)}" ${BUTTON}>View listing</a>`);
  if (telHref(l.contact_phone)) buttons.push(`<a href="${esc(telHref(l.contact_phone))}" ${BUTTON}>Call agent</a>`);
  return `<table role="presentation" width="600" cellpadding="0" cellspacing="0" border="0" style="width: 100%; max-width: 600px; border: 1px solid #ddd; margin: 0 0 18px;"><tr><td style="padding: 16px;">
${photo && link ? `<a href="${esc(link)}">${photo}</a>` : photo}<p style="margin: 0;">${lines.join("<br>")}</p>${buttons.length ? `\n<p style="margin: 12px 0 0;">${buttons.join("")}</p>` : ""}
</td></tr></table>`;
}

function cardText(item, criteria) {
  const l = item.listing;
  const lines = [`${label(l)}: ${facts(l)}`, where(l, criteria), `Why: ${why(l, criteria)}.`];
  if (missing(l).length) lines.push(`Unverified: ${missing(l).join(", ")}.`);
  if (l.contact_phone) lines.push(`Call: ${[l.contact_name, l.contact_phone].filter(Boolean).join(", ")}`);
  if (firstUrl(l)) lines.push(firstUrl(l));
  return lines.join("\n");
}

const linkHtml = (l) => (firstUrl(l) ? `<a href="${esc(firstUrl(l))}" ${A}>${esc(label(l))}</a>` : esc(label(l)));
const closeLine = (i, criteria) => `${label(i.listing)}, ${money(i.listing.price)}: ${missLabel(i.miss, i.listing, criteria)}`;
const dropLine = (d) => `${label(d.listing)}, ${money(d.from)} → ${money(d.listing.price)}`;

// top: [{ listing, score }] best first, already cut to 5; total: how many new
// matches there were. close: [{ listing, score, miss }]. drops: [{ listing, from }].
export function renderDigest({ top = [], total = top.length, close = [], drops = [], criteria, unsubscribeUrl, site = SITE }) {
  const page = `${site}/clinton-hill`;
  const more = total > top.length ? `${total - top.length} more on the page.` : "";
  const html = [];
  const text = [];
  if (top.length) {
    html.push(`<p style="margin: 0 0 12px;"><b>New listings</b></p>`, ...top.map((i) => card(i, criteria)));
    text.push("New listings", ...top.map((i) => cardText(i, criteria)));
    if (more) {
      html.push(`<p style="margin: 0 0 18px;"><a href="${esc(page)}" ${A}>${esc(more)}</a></p>`);
      text.push(more);
    }
  }
  if (close.length) {
    const rows = close.map((i) => `${linkHtml(i.listing)}, ${esc(money(i.listing.price))}: ${esc(missLabel(i.miss, i.listing, criteria))}`);
    html.push(`<p style="margin: 18px 0;"><b>Close calls</b><br>${rows.join("<br>")}</p>`);
    text.push(["Close calls", ...close.map((i) => `${closeLine(i, criteria)}\n${firstUrl(i.listing)}`.trim())].join("\n"));
  }
  if (drops.length) {
    const rows = drops.map((d) => `${linkHtml(d.listing)}, ${esc(money(d.from))} → ${esc(money(d.listing.price))}`);
    html.push(`<p style="margin: 18px 0;"><b>Price drops</b><br>${rows.join("<br>")}</p>`);
    text.push(["Price drops", ...drops.map((d) => `${dropLine(d)}\n${firstUrl(d.listing)}`.trim())].join("\n"));
  }
  return {
    subject: digestSubject({ top, total, close, drops }),
    html: `<!doctype html>
<html><body style="${STYLE} margin: 0; padding: 20px;">
${html.join("\n")}
<p style="margin: 36px 0 0;"><a href="${esc(page)}" ${A}>See all listings</a><br>
Criteria: ${esc(describe(criteria))}.<br>
<a href="${esc(unsubscribeUrl)}" ${A}>Unsubscribe</a></p>
</body></html>`,
    text: [...text, `See all listings: ${page}`, `Criteria: ${describe(criteria)}.`, `Unsubscribe: ${unsubscribeUrl}`].join("\n\n"),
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
<p style="margin: 0 0 18px;">Someone asked on the Clinton Hill rentals page to send new listings to this address each morning.</p>
<p style="margin: 0 0 18px;"><a href="${esc(confirmUrl)}" ${A}>Confirm</a></p>
<p style="margin: 0;">If that wasn't you, ignore this. Nothing will be sent.</p>
</body></html>`,
    text: `Someone asked on the Clinton Hill rentals page to send new listings to this address each morning.\n\nConfirm: ${confirmUrl}\n\nIf that wasn't you, ignore this. Nothing will be sent.`,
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
