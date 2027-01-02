# ryanwatt.ca

Personal site. Astro turns Markdown into static HTML and does nothing else.

## The three rules

**1. Pages, not posts.** A commonplace book, not a blog. No dates, no feed, no
tags, no pagination, no drafts workflow — all absent on purpose. A page is a
durable thing revised in place. Do not add blog machinery.

**2. Humble, not decorated.** (Revised December 2026; it used to be a
reconstruction of patrickcollison.com, see DECISIONS.md 19.) Black on white,
Helvetica throughout, regular weight, hierarchy from size and space. No lines or
rules, no cards, shadows, gradients, accents or colour. Little text: nobody
reads it, so say it in a sentence. The menu is a vertical list in the right-hand
third of every page. The homepage is a scroll of one plain statement per screen,
each leading to a page, and the menu text grows with the scroll. The screens
follow the menu order, so the large word only ever moves down the list. On other
pages it keeps moving: the current page starts largest and the size glides to
the next page by the bottom (`public/menu.js`, Dec 2026). On phones the menu is
a strip pinned to the top, and the largest word slides to its middle. The About headshot is
round. Its first
screen says "Hi, I'm Ryan Watt." (full name since Dec 2026, so name searches
match); otherwise the name is never set as a header at the top. Do not add
decoration for its own sake. Still no webfonts, CSS variables, dark mode or
`<h1>` echoing the page title on text pages.

**3. The stylesheet is hand-written and served raw.** `public/style.css` goes
to the browser exactly as typed — no bundler, no hashing, no minification. It
has literal values and no variables. Keep it short enough to read in one pass.

## Adding a page

Create `src/content/pages/<slug>.md`. The filename is the URL and the nav link
appears automatically.

```markdown
---
title: Fast
---

Content here. No leading heading — the title is in <title> and the nav.
```

Frontmatter: `title` (required), `nav` (`false` to publish unlisted), `order`
(lower sorts first; otherwise alphabetical), `description` (meta only).

Current nav order is explicit, not alphabetical: About (1), Experience (2),
Projects (3), Writing (4), Athletics (5), Favorites (6), Photos (7), Contact (8).
Workflows is hidden (since Dec 2026, still at `/workflows`); /clinton-hill
is linked from Projects, not the nav. About also carries the contact details, below the intro. The
homepage renders the About page (no intro gate since Nov 2026), with About
marked current in the nav. The "Ryan Watt" title is plain text, not a link.
Colophon was removed. Interests was folded into About; Goals was removed.

## Layout grid

Every page hangs off the same two numbers, both relative to the window since
the Dec 2026 redesign. The left edge is **8vw**: the text column, the About
headshot, the homepage screens and the photo grid all begin there. Content
starts **18vh down**, level with the top of the menu (`#menu`, `#content` and
`#gallery`). The menu takes the right-hand third, from 66.66vw. On the gallery
the drop is `padding-top`, not `margin-top`: the grid is the first in-flow
child there, and a top margin would collapse through `<body>`.

Anything laid across the page follows an odd-column model (7 / 5 / 3 / 1):
divide the width between the 8vw edge and the menu into an odd number of equal
columns with a fixed gutter, and place nothing off a column's left edge. The
photo grid is the worked example: 3 columns, 24px gutter. Anything wider than
the text column (the race and ledger tables) must still end left of the menu;
check at 721px and 1280px.

## Images

Put them in `public/` and reference them with a raw `<img>` in the Markdown,
with explicit `width` and `height` so nothing shifts as the page loads:

```html
<img src="/headshot.jpg" width="128" height="130" alt="Ryan Watt" />
```

Resize before committing — source photos are megabytes and this site's
homepage is under 2 KB. Roughly 2× the display size is right for retina:

```
sips -Z 260 -s format jpeg -s formatOptions 82 in.jpg --out public/out.jpg
```

Re-encoding also drops EXIF, which matters: phone photos can carry GPS.

## Photos gallery

The Photos page sets `gallery: true` and is a grid of thumbnails, **three
across**, newest first, on the layout grid above. Each photo is a `<figure>`:

```html
<figure>
  <img src="/photos/thumbs/p18.jpg" data-full="/photos/p18.jpg" width="500" height="333" loading="lazy" alt="Vancouver" />
  <figcaption>Vancouver, July 2026</figcaption>
</figure>
```

The full-size image lives at `public/photos/` and the grid thumbnail at
`public/photos/thumbs/` (≈500px wide). The full URL sits in `data-full`, not a
wrapping `<a href>`: `public/gallery.js` (served raw, like the stylesheet) reads
it to build the lightbox, where the caption — `Location, Month Year`, hidden in
the grid — shows tight under the enlarged photo. There's no plain link to the
full image, and gallery.js also swallows right-click and drag on the photos, so
the one-click save is off. That only deters casual saving: the files are still
served and a screenshot always works — real protection isn't possible on a
static host. To add a photo: resize the original to both sizes, drop a
`<figure>` at the top of the list, done.

```
sips -Z 1440 -s format jpeg -s formatOptions 80 in.jpg --out public/photos/pNN.jpg
sips -Z 500  -s format jpeg -s formatOptions 80 in.jpg --out public/photos/thumbs/pNN.jpg
```

## Experience

The site's digital resume, written to match LinkedIn line for line (decision
18). Each role is **Company.** title, Month Year–Month Year, then one opening
sentence, then a plain `- ` list of results with the hands-on part and the
outcome. No `<details>` dropdowns: everything is on the page. LinkedIn carries
the same opening sentence and results; the site may add more, never different
numbers. The timeline that used to sit in the left column was removed in Nov
2026 (decision 16).

## How a page is written

The same few patterns on every page, so nothing reads as designed:

- **One type size.** Everything is 13px, headings included (bold, body size).
  No larger or smaller text, no grey dimming, no hover effects on text.
- **Bold only opens an item.** `**Name.** Then a plain sentence.` The name is a
  link when there's somewhere to go. Never bold a phrase mid-sentence.
- **Lists of links stay plain:** `[Title](url). One plain sentence.` List items
  are never bold. The separator is a period, never a dash: no em dashes in
  prose. Nothing is bold unless an item follows it, so no bold titles or bold
  pseudo-headings.
- **Headings (`##`) only to split a long page** into sections (Athletics,
  Workflows). Short pages use bold-name items instead.
- **Clear language.** Short sentences, concrete numbers, no slogans, no
  rule-of-three lines, no jargon a friend wouldn't use.

**Essays and talks** (the pieces listed on `/writing`, published with
`nav: false`) open with the title as a `#` line, since they have no nav entry
to name them. Every factual claim links its source inline, on the words that
make the claim, to the primary source (the paper, the agency table, the
company's own statement), and every source is also listed under a `## Sources`
heading at the end. Fewest words that carry
the argument: the essay is an organization of its sources plus Ryan's view.

Facts kept in step with LinkedIn: technical owner of AI adoption at Kaltura
(official title Senior Account Manager, Emerging Markets); current customers
AT&T, PwC, General Motors, Thomson Reuters and the United Nations (State Farm
and Raytheon in the role's full description); earlier book J.P. Morgan Chase,
Vanguard and NVIDIA, always in the past tense; J.P. Morgan knowledge platform,
350K employees, KPI beaten by 7.3%; Top Performer awards are worldwide: 2023, H1 2024 and H1 2025 (161% and $1.33M are full-year 2024 quota figures);
Worldwide Top Performer 2023, H1 2024 and H1 2025, $2.5M+ new ARR from 2023 to 2025; Revin CS and
Forward Deployed Engineering team scaled from 2 to 8 people; Kaltura titles: Customer Success Manager, Media & Telecom (Sep 2020–Sep 2022), then Customer Success Manager, Enterprise (Oct 2022–Jan 2026);
Kaltura Media & Telecom about 50 accounts; pricing and packaging initiative (43% margins, $840K) sits in the Media & Telecom role, after the July 2021 IPO; Revin Jan–Sep 2026; Columbia BA, Art
History (concentration in Psychology), May 2020, Dean's List (no Latin honors); U.S. national champion (team) at Columbia.

**Summaries travel with the facts.** Each page's `description` is its meta
description and its line in `/llms.txt`, which agents read first. When a role,
title, employer, customer list or other fact above changes, update the
`description` of About and Experience (and of any other page that states it)
in the same PR. If the contact email or profile links change, update
`src/pages/llms.txt.ts` too.

**Email stays readable.** Write the address as
`<!--email_off--><a href="mailto:…">…&#64;…</a><!--/email_off-->`, so
Cloudflare's email protection doesn't hide it from agents. Ryan chose to keep
it readable (Dec 2026).

## Workflows ledger

The Hours saved table on `/workflows` is copied from a private log
(`time-saved.md` in the private-context repository) by hand, never at build
time:

```
npm run ledger -- ~/path/to/time-saved.md --deny ~/path/to/ledger-deny.txt
```

`scripts/sync-ledger.mjs` replaces only what sits between the
`<!-- ledger:start -->` and `<!-- ledger:end -->` markers. Only rows marked
`Public: yes` are copied; a public row containing any term from the deny file
(customer, client and collector names, kept in the private repository) stops
the sync before anything is written. Review the diff before committing. The
source table needs columns Task, Tools, Before, After, Runs/mo, Public; logic
and tests are in `scripts/ledger.js` and `scripts/ledger.test.mjs`.

## Commands

| Command | Does |
| --- | --- |
| `npm run dev` | Dev server on :4321 |
| `npm run verify` | Type check, tests, then production build |
| `npm test` | Tests for the visit logging in `analytics/`, the ledger sync and `rentals/` |
| `npm run ledger -- <log>` | Copy public rows of the time log into `/workflows` |
| `npm run build` | Static build to `dist/` |

Run `npm run verify` before pushing.

## Colour contrast

There is no automated gate — the palette is three literals and rarely moves.
Current: `#333` on `#fff` is 12.63:1, `#0864c7` on `#fff` is 5.74:1. Both clear
WCAG AA. If you change a colour, check it stays above 4.5:1.

## Visit logging

`functions/_middleware.js` logs each page view to D1 after the page is served;
`functions/admin.js` is the private report. The logic lives in `analytics/`
with tests (`npm test`). Rules:

- Nothing analytics-related goes into the pages, `Base.astro`, or `public/`
  (other than `_routes.json`). No beacon, no cookie, no client script.
- The middleware must return the built response untouched and must never
  throw; a failed write is swallowed.
- Never store the IP address. Everything rendered on `/admin` is escaped.
- A new image or asset path at the top level of `public/` should be added to
  the `exclude` list in `public/_routes.json`.
- `analytics/log.js` is shared with the `ryanbwatt/art-moves` repository, which
  writes to the same database under its own `site` label. Keep the two copies
  identical. Schema changes may only add columns.
- `/admin` is not a site page: it has its own inline styles and is not in the
  nav.
- `/admin?likely=1` is the "likely people" view: it also drops cloud and
  hosting networks (`CLOUD_ASNS` in `analytics/report.js`) and one-hit homepage
  visits with no referrer or tag. It is computed at read time, so changing the
  list re-counts history and `log.js` is untouched.

## Clinton Hill rental search

`/clinton-hill` is an app page like `/admin` (decision 17), open to anyone
with the link since Dec 2026 (it had a password before). It covers Clinton
Hill, Fort Greene and, since Dec 2026, Brooklyn Heights.
It is not a site page and doesn't follow the page rules above: own inline
styles, one inline script, a full-width table. Since Nov 30 2026 it has one
nav link (in `src/layouts/Base.astro`); otherwise nothing for it goes in
`public/`, `src/` or the sitemap.

- `functions/clinton-hill/index.js` serves the page;
  `functions/clinton-hill/api/[[path]].js` routes the API.
- `rentals/` holds the logic, tested in `rentals/rentals.test.mjs`.
  `match.js` is shared by the page, the API and the email, and must stay free
  of DOM and Workers APIs; everything in it lives inside `makeMatcher()` so it
  can be sent to the browser as text.
- Data lives in the D1 database `clinton-hill` (binding `CH_DB`), never in
  the repository. `rentals/schema.sql` and `SCHEMA` in `rentals/db.js` must
  stay identical (a test checks); add columns, don't change them.
- Secrets: `CH_COOKIE_SECRET` (keys the hashed visitor id for the write
  rate limit), `CH_INGEST_TOKEN`, `RESEND_API_KEY`. Without
  `CH_COOKIE_SECRET` and the binding, nothing is served. `CH_PASSWORD` is no
  longer read.
- With no password, the writes anyone can make are limited per visitor:
  subscribe 3 a minute, defaults and agent phones 20 a minute.
- Anchors named in `SEED` (Fort Greene Park, Brooklyn Heights) are public. Any
  other anchor, such as a home address typed in on the page, is private: the
  email uses it and the API never returns it (`publicCriteria` in
  `rentals/service.js`). Saving from the page keeps stored private anchors.
- `south_of_myrtle` only means something along Myrtle. West of Flatbush Ave
  Ext, everything below 40.7015 (Brooklyn Heights, Downtown) counts as south,
  DUMBO and Vinegar Hill as north (`southOfMyrtle` in `rentals/ingest.js`).
- Never commit a listing, a subscriber or a private address.
- An unknown location passes the distance filter and scores 0 for it. Ingest
  fills missing `lat`/`lng` from the US Census geocoder (no key), at most 40
  addresses a run, and sets `south_of_myrtle` from the point when it's null.
- The digest goes out only when New listings (max 5), Close calls (new today,
  missing exactly one rule; max 3) or Price drops (on listings already sent;
  max 3) has something. The `sent` table keeps a listing to one email per
  subscriber, and a price drop to one email per new price.

### The daily run

A Claude scheduled task, "Clinton Hill listings", weekdays at about 10 AM
America/New_York (since Jan 2027). It runs in the "2br Search" cloud
environment, which holds `CH_INGEST_TOKEN` (never in the prompt, the
repository or a log), and reads StreetEasy, Zillow, RentHop and Corcoran
through Claude in Chrome on Ryan's Mac, since those sites block cloud
requests. The page's stale warning allows 74 hours over the weekend and 26
on other days. The core of the prompt:

```
Find two-bedroom rentals in Clinton Hill, Fort Greene and Brooklyn Heights,
Brooklyn, listed on StreetEasy, Zillow, Craigslist, RentHop and Corcoran. Try each site once. If a
site blocks the request (403, a captcha, or no results), report it as
"failed: <reason>" and move on. No workarounds.

For each listing, read the listing page and record: address, unit, price,
net_effective, beds, baths, sqft, broker_fee, building_type (brownstone,
walkup, elevator, new_dev or unknown), floor (a number, garden, basement, top
or unknown), on_park_ave (true/false), south_of_myrtle (true/false if clear; true for
every Brooklyn Heights listing),
lat and lng if the page shows them, photo_url (the first photo's direct image
URL, https, or null), light and ceilings (the listing's own words, or null),
laundry (in_unit, building, none or unknown), dogs (yes, no or unknown),
contact_name, contact_phone, contact_email, and sources: [{ site, url }]. Merge
the same apartment found on two sites into one listing with both sources.
Never guess a value: leave it null or unknown.

Agent contact, every listing:
- Set contact_name and contact_phone when the source shows them.
  StreetEasy: the "Listed by" agent; if no direct number, the brokerage's main
  line, with contact_name "<Brokerage> (office)". Craigslist: the number in the
  post body, if any. Zillow, RentHop, Corcoran: the listing agent's number.
- Never invent or guess a number. Leave both fields null if none is shown.

POST it as JSON to https://ryanwatt.ca/clinton-hill/api/ingest with header
"Authorization: Bearer $CH_INGEST_TOKEN":
{ "run_id": "<now, ISO UTC>", "sources": { "streeteasy": "ok", ... },
  "listings": [ ... ] }

Reply starting "From Claude – Clinton Hill listings:" with the response
counts (new, updated, off_market, geocoded, matched_new, close_new,
price_drops, emailed) and each source's status.
```

Ingest never overwrites a stored contact with an empty value (mergeFields in
rentals/ingest.js).

### Sunday check

The web manager reports `/clinton-hill` as Broken unless the latest run
(`/clinton-hill/api/listings`, `run.id`) is under 74 hours old (Friday's run
covers the weekend) with at least
2 of 5 sources `ok`, and at least half of active listings have a location and
a photo.

## Deployment

Cloudflare Pages from `main`. Build `npm run build`, output `dist`.
