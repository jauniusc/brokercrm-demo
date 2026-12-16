// Loose matching between a buyer requirement and a listing — used to
// surface "who already has something like this" (on the requirement) and
// "who's looking for this" (on the listing). Deliberately permissive:
// a field on either side that's left blank never disqualifies a match,
// since a broker filling in only price+type still wants a useful list.

export type MatchListing = {
  id: string;
  title: string;
  deal_type: string | null;
  property_type: string;
  price: number | null;
  area_sqm: number | null;
  status: string;
  municipality: string | null;
  settlement: string | null;
  microdistrict: string | null;
  street: string | null;
  address: string | null;
};

export type MatchRequirement = {
  id: string;
  title: string;
  status: string;
  deal_type: string;
  property_type: string | null;
  locations: string | null;
  area_min: number | null;
  area_max: number | null;
  price_min: number | null;
  price_max: number | null;
  /** The new category picker; older rows only have property_type. */
  property_main?: string | null;
  city?: string | null;
  district?: string | null;
  street?: string | null;
};

const REQUIREMENT_DEAL_TYPE_TO_LISTING: Record<string, string> = {
  pirkimas: "Pardavimas",
  nuoma: "Nuoma",
};

// A requirement's category is broader than a listing's property_type, so it
// narrows the search only where the mapping is unambiguous. A category left
// out of this map (vystomas, specialios, kitas) matches any kind of object.
const CATEGORY_TO_LISTING_TYPES: Record<string, string[]> = {
  gyvenamasis: ["apartment", "house"],
  komercinis: ["commercial"],
  pramoninis: ["commercial"],
  sklypai: ["land"],
};

function withinRange(min: number | null, max: number | null, value: number | null) {
  if (value == null) return true;
  if (min != null && value < min) return false;
  if (max != null && value > max) return false;
  return true;
}

export function doesMatch(req: MatchRequirement, listing: MatchListing): boolean {
  if (listing.status !== "active") return false;

  if (req.deal_type && listing.deal_type) {
    const expected = REQUIREMENT_DEAL_TYPE_TO_LISTING[req.deal_type];
    if (expected && listing.deal_type !== expected) return false;
  }

  if (req.property_type && req.property_type !== listing.property_type) return false;

  if (req.property_main) {
    const allowed = CATEGORY_TO_LISTING_TYPES[req.property_main];
    if (allowed && !allowed.includes(listing.property_type)) return false;
  }

  if (!withinRange(req.price_min, req.price_max, listing.price)) return false;
  if (!withinRange(req.area_min, req.area_max, listing.area_sqm)) return false;

  const terms = [
    ...(req.locations ?? "").split(","),
    req.city ?? "",
    req.district ?? "",
    req.street ?? "",
  ]
    .map((t) => t.trim().toLowerCase())
    .filter(Boolean);

  if (terms.length > 0) {
    const listingLocation = [
      listing.municipality,
      listing.settlement,
      listing.microdistrict,
      listing.street,
      listing.address,
    ]
      .filter(Boolean)
      .join(" ")
      .toLowerCase();

    if (!terms.some((term) => listingLocation.includes(term))) return false;
  }

  return true;
}

export function matchingListings(req: MatchRequirement, listings: MatchListing[]) {
  return listings.filter((l) => doesMatch(req, l));
}

export function matchingRequirements(listing: MatchListing, requirements: MatchRequirement[]) {
  // A closed requirement ("rasta") is no longer looking for anything.
  return requirements.filter((r) => r.status === "active" && doesMatch(r, listing));
}
