// Which listings fit the Clinton Hill search, and how well. Shared by the
// page (in the browser), the API and the morning email, so all three agree.
//
// Everything lives inside makeMatcher() so the same code can be sent to the
// browser as text (MATCHER_SOURCE) without a bundler: the function refers to
// nothing outside itself. No DOM, no Workers APIs. Tests: rentals.test.mjs.
//
// Rule for unknowns: an unknown value never passes a filter and never earns
// points. A listing with no stated laundry is not "maybe in-unit". Two
// exceptions: dogs under "yes_or_unknown", and location, since most listings
// arrive without coordinates. An unknown location passes, scores 0 distance
// points and is listed by unverified().

function makeMatcher() {
  const WEIGHTS = {
    brownstone: 30,
    walkup: 15,
    floor: 15, // 2nd floor or higher, or an above-ground garden
    light: 15, // the listing's own words about light
    ceilings: 10, // the listing's own words about ceilings or moldings
    distance: 10, // full points at an anchor, falling to 0 at max_anchor_miles
    price_target: 5,
    in_unit_laundry: 5,
  };

  const BUILDING_TYPES = ["brownstone", "walkup", "elevator", "new_dev", "unknown"];
  const EXCLUDES = ["new_dev", "basement", "park_ave"];
  const DOGS = ["yes", "yes_or_unknown", "any"];
  const LAUNDRY = ["any", "in_unit_or_building", "in_unit"];

  const SEED = {
    beds_min: 2,
    price_target: [5000, 6000],
    price_show: [4000, 7500],
    building_types: ["brownstone", "walkup"],
    exclude: ["new_dev", "basement", "park_ave"],
    require_south_of_myrtle: true,
    dogs: "yes_or_unknown",
    laundry: "any",
    // Private anchors (a home address) are added on the page, not committed:
    // this repository is public.
    anchors: [
      { name: "Fort Greene Park", lat: 40.6903, lng: -73.9757 },
      { name: "Brooklyn Heights", lat: 40.6955, lng: -73.9945 }, // Montague and Henry
    ],
    max_anchor_miles: 1.0,
  };

  const int = (v, lo, hi, fallback) => {
    const n = Math.round(Number(v));
    return Number.isFinite(n) && n >= lo && n <= hi ? n : fallback;
  };
  const num = (v, lo, hi, fallback) => {
    const n = Number(v);
    return Number.isFinite(n) && n >= lo && n <= hi ? n : fallback;
  };
  const pair = (v, fallback) => {
    if (!Array.isArray(v) || v.length !== 2) return fallback.slice();
    const a = int(v[0], 0, 100000, null);
    const b = int(v[1], 0, 100000, null);
    if (a === null || b === null) return fallback.slice();
    return a <= b ? [a, b] : [b, a];
  };
  const subset = (v, allowed, fallback) =>
    Array.isArray(v) ? allowed.filter((x) => v.includes(x)) : fallback.slice();
  const oneOf = (v, allowed, fallback) => (allowed.includes(v) ? v : fallback);

  // Takes anything (a saved row, a PUT body, the page's form) and returns a
  // complete, valid criteria object. Unknown keys are dropped.
  function cleanCriteria(input) {
    const c = input && typeof input === "object" ? input : {};
    const anchors = (Array.isArray(c.anchors) ? c.anchors : SEED.anchors)
      .map((a) => ({
        name: String((a && a.name) || "").trim().slice(0, 60),
        lat: num(a && a.lat, 40.4, 41.0, null),
        lng: num(a && a.lng, -74.3, -73.6, null),
      }))
      .filter((a) => a.name && a.lat !== null && a.lng !== null)
      .slice(0, 5);
    return {
      beds_min: int(c.beds_min, 0, 6, SEED.beds_min),
      price_target: pair(c.price_target, SEED.price_target),
      price_show: pair(c.price_show, SEED.price_show),
      building_types: subset(c.building_types, BUILDING_TYPES, SEED.building_types),
      exclude: subset(c.exclude, EXCLUDES, SEED.exclude),
      require_south_of_myrtle:
        typeof c.require_south_of_myrtle === "boolean"
          ? c.require_south_of_myrtle
          : SEED.require_south_of_myrtle,
      dogs: oneOf(c.dogs, DOGS, SEED.dogs),
      laundry: oneOf(c.laundry, LAUNDRY, SEED.laundry),
      anchors,
      max_anchor_miles: num(c.max_anchor_miles, 0.1, 5, SEED.max_anchor_miles),
    };
  }

  function miles(a, b) {
    const rad = (d) => (d * Math.PI) / 180;
    const dLat = rad(b.lat - a.lat);
    const dLng = rad(b.lng - a.lng);
    const h =
      Math.sin(dLat / 2) ** 2 +
      Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
    return 3958.8 * 2 * Math.asin(Math.sqrt(h));
  }

  // { name, miles } for the closest anchor, or null when either side is unknown.
  function nearestAnchor(listing, criteria) {
    if (typeof listing.lat !== "number" || typeof listing.lng !== "number") return null;
    let best = null;
    for (const a of criteria.anchors) {
      const d = miles(listing, a);
      if (!best || d < best.miles) best = { name: a.name, miles: d };
    }
    return best;
  }

  const type = (l) => (BUILDING_TYPES.includes(l.building_type) ? l.building_type : "unknown");
  const floorNumber = (l) => {
    const n = parseInt(l.floor, 10);
    return Number.isFinite(n) ? n : null;
  };
  const upstairs = (l) => {
    const n = floorNumber(l);
    return l.floor === "garden" || l.floor === "top" || (n !== null && n >= 2);
  };
  const said = (v) => typeof v === "string" && v.trim().length > 0;

  // Every filter a listing fails, as short labels. Empty means it matches.
  function failures(listing, criteria) {
    const c = criteria;
    const l = listing;
    const out = [];
    if (typeof l.beds !== "number" || l.beds < c.beds_min) out.push("beds");
    if (typeof l.price !== "number" || l.price < c.price_show[0] || l.price > c.price_show[1]) {
      out.push("price");
    }
    if (!c.building_types.includes(type(l))) out.push("type");
    if (c.exclude.includes("new_dev") && type(l) === "new_dev") out.push("new_dev");
    if (c.exclude.includes("basement") && l.floor === "basement") out.push("basement");
    if (c.exclude.includes("park_ave") && l.on_park_ave === 1) out.push("park_ave");
    if (c.require_south_of_myrtle && l.south_of_myrtle !== 1) out.push("myrtle");
    if (c.dogs === "yes" && l.dogs !== "yes") out.push("dogs");
    if (c.dogs === "yes_or_unknown" && l.dogs === "no") out.push("dogs");
    if (c.laundry === "in_unit" && l.laundry !== "in_unit") out.push("laundry");
    if (c.laundry === "in_unit_or_building" && l.laundry !== "in_unit" && l.laundry !== "building") {
      out.push("laundry");
    }
    if (c.anchors.length) {
      const near = nearestAnchor(l, c);
      if (near && near.miles > c.max_anchor_miles) out.push("distance");
    }
    return out;
  }

  function matches(listing, criteria) {
    return failures(listing, criteria).length === 0;
  }

  // 0–100, for sorting and the "top match" label.
  function score(listing, criteria) {
    const l = listing;
    const c = criteria;
    let s = 0;
    if (type(l) === "brownstone") s += WEIGHTS.brownstone;
    if (type(l) === "walkup") s += WEIGHTS.walkup;
    if (upstairs(l)) s += WEIGHTS.floor;
    if (said(l.light)) s += WEIGHTS.light;
    if (said(l.ceilings)) s += WEIGHTS.ceilings;
    const near = nearestAnchor(l, c);
    if (near) {
      s += Math.max(0, WEIGHTS.distance * (1 - near.miles / c.max_anchor_miles));
    }
    if (typeof l.price === "number" && l.price >= c.price_target[0] && l.price <= c.price_target[1]) {
      s += WEIGHTS.price_target;
    }
    if (l.laundry === "in_unit") s += WEIGHTS.in_unit_laundry;
    return Math.round(s);
  }

  const TYPE_LABEL = {
    brownstone: "Brownstone",
    walkup: "Walk-up",
    elevator: "Elevator building",
    new_dev: "New development",
    unknown: "Building type unknown",
  };

  function floorLabel(l) {
    if (l.floor === "garden") return "garden floor";
    if (l.floor === "top") return "top floor";
    if (l.floor === "basement") return "basement";
    const n = floorNumber(l);
    if (n === null) return "floor unknown";
    const suffix = n === 1 ? "st" : n === 2 ? "nd" : n === 3 ? "rd" : "th";
    return `${n}${suffix} floor`;
  }

  // One line on why it fits, for the email.
  function why(listing, criteria) {
    const parts = [];
    if (type(listing) === "brownstone") parts.push("brownstone");
    if (type(listing) === "walkup") parts.push("walk-up");
    if (upstairs(listing)) parts.push(floorLabel(listing));
    if (said(listing.light)) parts.push(`light: "${listing.light.trim().slice(0, 80)}"`);
    if (said(listing.ceilings)) parts.push(`ceilings: "${listing.ceilings.trim().slice(0, 80)}"`);
    if (listing.laundry === "in_unit") parts.push("in-unit laundry");
    return parts.join(", ") || "meets the filters";
  }

  // What the listing doesn't say, so it can be asked.
  function unverified(listing) {
    const out = [];
    if (typeof listing.lat !== "number" || typeof listing.lng !== "number") out.push("location");
    if (!["in_unit", "building", "none"].includes(listing.laundry)) out.push("laundry");
    if (!["yes", "no"].includes(listing.dogs)) out.push("dogs");
    if (!said(listing.broker_fee)) out.push("broker fee");
    if (type(listing) === "unknown") out.push("building type");
    if (floorNumber(listing) === null && !["garden", "top", "basement"].includes(listing.floor)) {
      out.push("floor");
    }
    return out;
  }

  // The criteria in one line, for the email footer.
  function describe(criteria) {
    const c = criteria;
    const money = (n) => "$" + n.toLocaleString("en-US");
    const parts = [
      `${c.beds_min}+ beds`,
      `${money(c.price_show[0])}–${money(c.price_show[1])} (target ${money(c.price_target[0])}–${money(c.price_target[1])})`,
      c.building_types.map((t) => TYPE_LABEL[t].toLowerCase()).join(" or "),
    ];
    if (c.require_south_of_myrtle) parts.push("south of Myrtle");
    if (c.exclude.includes("park_ave")) parts.push("not on Park Ave");
    if (c.exclude.includes("basement")) parts.push("no basements");
    if (c.dogs === "yes") parts.push("dogs allowed");
    if (c.dogs === "yes_or_unknown") parts.push("dogs not ruled out");
    if (c.laundry === "in_unit") parts.push("in-unit laundry");
    if (c.laundry === "in_unit_or_building") parts.push("laundry in unit or building");
    if (c.anchors.length) {
      parts.push(`within ${c.max_anchor_miles} mi of ${c.anchors.map((a) => a.name).join(" or ")}`);
    }
    return parts.join(", ");
  }

  // Display order by bedrooms: 2 first (the target), then 3, then 4+, then
  // anything unknown or smaller. Score breaks ties inside a group.
  function bedRank(l) {
    if (l.beds === 2) return 0;
    if (l.beds === 3) return 1;
    if (typeof l.beds === "number" && l.beds > 3) return 2;
    return 3;
  }

  return {
    WEIGHTS,
    SEED,
    BUILDING_TYPES,
    TYPE_LABEL,
    cleanCriteria,
    miles,
    nearestAnchor,
    failures,
    matches,
    score,
    floorLabel,
    why,
    unverified,
    describe,
    bedRank,
  };
}

const M = makeMatcher();

export const {
  WEIGHTS,
  SEED,
  BUILDING_TYPES,
  TYPE_LABEL,
  cleanCriteria,
  miles,
  nearestAnchor,
  failures,
  matches,
  score,
  floorLabel,
  why,
  unverified,
  describe,
  bedRank,
} = M;

// The same code as text, for the page's inline script. Evaluates to the
// object makeMatcher() returns.
export const MATCHER_SOURCE = `(${makeMatcher.toString()})()`;
