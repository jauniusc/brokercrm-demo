// Address search, currently backed by OpenStreetMap's free Nominatim
// service. Swapping to a paid provider (e.g. Google Places) later only
// means rewriting this module — callers only see the normalized shape below.
export type GeocodeResult = {
  label: string;
  street: string | null;
  houseNumber: string | null;
  settlement: string | null;
  microdistrict: string | null;
  municipality: string | null;
  country: string | null;
  lat: number | null;
  lon: number | null;
};

type NominatimAddress = {
  road?: string;
  house_number?: string;
  city?: string;
  town?: string;
  village?: string;
  suburb?: string;
  neighbourhood?: string;
  municipality?: string;
  // Lithuanian municipalities ("Vilniaus miesto savivaldybė") come back
  // under state_district, not municipality — without it the listing form's
  // Savivaldybė field silently stayed empty on every address picked.
  state_district?: string;
  county?: string;
  country?: string;
};

type NominatimItem = {
  display_name: string;
  category?: string;
  addresstype?: string;
  address?: NominatimAddress;
  lat?: string;
  lon?: string;
};

// Nominatim ranks businesses at an address above the address itself, so a
// search for "Gedimino pr. 9" comes back led by a shopping centre, then
// three restaurants inside it, each pinned to its own doorway tens of
// metres apart — pick the top hit and the marker lands on a café rather
// than the building. Only these categories describe a place on the map
// rather than a tenant of one, so POI hits are dropped entirely.
const ADDRESS_CATEGORIES = new Set(["place", "building", "highway", "boundary", "landuse"]);

const LT_COUNTRY_CODE = "lt";

// Nominatim's usage policy allows about one request per second. The same
// address gets looked up over and over (every keystroke of it, several
// brokers typing the same street), so answers are kept in memory for a day.
const CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const CACHE_MAX_ENTRIES = 500;
const cache = new Map<string, { storedAt: number; results: GeocodeResult[] }>();

function cachedResults(key: string) {
  const hit = cache.get(key);
  if (!hit) return null;
  if (Date.now() - hit.storedAt > CACHE_TTL_MS) {
    cache.delete(key);
    return null;
  }
  return hit.results;
}

function rememberResults(key: string, results: GeocodeResult[]) {
  if (cache.size >= CACHE_MAX_ENTRIES) {
    const oldestKey = cache.keys().next().value;
    if (oldestKey !== undefined) cache.delete(oldestKey);
  }
  cache.set(key, { storedAt: Date.now(), results });
}

function buildLabel(address: NominatimAddress, fallback: string) {
  const street = [address.road, address.house_number].filter(Boolean).join(" ");
  const settlement = address.city ?? address.town ?? address.village ?? null;
  const parts = [street || null, address.suburb ?? address.neighbourhood ?? null, settlement];
  const label = parts.filter(Boolean).join(", ");
  // Some hits (a bare village, a road with no locality) don't have enough
  // parts to name themselves — keep Nominatim's own wording for those.
  return label.length > 0 ? label : fallback;
}

async function search(q: string, restrictToLithuania: boolean): Promise<NominatimItem[]> {
  const url = new URL("https://nominatim.openstreetmap.org/search");
  url.searchParams.set("format", "jsonv2");
  url.searchParams.set("addressdetails", "1");
  // Over-fetch: most hits for a city-centre address are POIs that the
  // filter below discards, and we still want a usable list afterwards.
  url.searchParams.set("limit", "20");
  url.searchParams.set("accept-language", "lt");
  url.searchParams.set("q", q);
  if (restrictToLithuania) url.searchParams.set("countrycodes", LT_COUNTRY_CODE);

  // Nominatim's usage policy requires a way to reach the operator, not a
  // specific person — this shouldn't be any one developer's own address.
  const contact = process.env.EMAIL_FROM_ADDRESS || "no-reply@broker-crm.invalid";
  const response = await fetch(url, {
    headers: { "User-Agent": `BrokerCRM/1.0 (${contact})` },
    // A slow Nominatim shouldn't hold the address field's spinner forever.
    signal: AbortSignal.timeout(8000),
  });

  if (!response.ok) return [];
  return (await response.json()) as NominatimItem[];
}

export async function geocode(query: string): Promise<GeocodeResult[]> {
  const q = query.trim();
  if (q.length < 3) return [];

  const cacheKey = q.toLowerCase();
  const cached = cachedResults(cacheKey);
  if (cached) return cached;

  // Lithuania first: a bare street name matches dozens of towns across
  // Europe, and this is a Lithuanian brokerage. Falling back to an
  // unrestricted search keeps foreign listings searchable.
  let items = await search(q, true);
  if (items.length === 0) items = await search(q, false);

  const seen = new Set<string>();
  const results: GeocodeResult[] = [];

  for (const item of items) {
    if (item.category && !ADDRESS_CATEGORIES.has(item.category)) continue;

    const address = item.address ?? {};
    const settlement = address.city ?? address.town ?? address.village ?? null;

    // One address can still appear more than once (the building plus the
    // address node on it); keep the first, which Nominatim ranks best.
    const key = [address.road, address.house_number, settlement, item.lat, item.lon]
      .map((p) => p ?? "")
      .join("|");
    if (seen.has(key)) continue;
    seen.add(key);

    results.push({
      label: buildLabel(address, item.display_name),
      street: address.road ?? null,
      houseNumber: address.house_number ?? null,
      settlement,
      microdistrict: address.suburb ?? address.neighbourhood ?? null,
      municipality:
        address.municipality ?? address.state_district ?? address.county ?? null,
      country: address.country ?? null,
      lat: item.lat ? Number(item.lat) : null,
      lon: item.lon ? Number(item.lon) : null,
    });

    if (results.length === 6) break;
  }

  rememberResults(cacheKey, results);
  return results;
}
