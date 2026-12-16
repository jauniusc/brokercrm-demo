import { getAuthUser, getCurrentProfile } from "@/lib/auth";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { formatLocation } from "./listing-view";
import { RadiusSearchBox } from "./radius-search-box";
import { ListingsTable, type ListingRow } from "./listings-table";
import { haversineKm } from "@/lib/geo";
import { memberLabel } from "../member-label";
import { selectAllPages } from "@/lib/supabase/batch-queries";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

async function getThumbnails(
  supabase: SupabaseServerClient,
  pathByListing: Record<string, string>,
) {
  const paths = Object.values(pathByListing);
  if (paths.length === 0) return {} as Record<string, string | undefined>;

  const { data: signed } = await supabase.storage
    .from("listing-images")
    .createSignedUrls(paths, 3600);

  const urlByPath = Object.fromEntries(
    (signed ?? []).map((s) => [s.path, s.signedUrl]),
  );

  return Object.fromEntries(
    Object.entries(pathByListing).map(([id, path]) => [
      id,
      urlByPath[path] as string | undefined,
    ]),
  ) as Record<string, string | undefined>;
}

export const metadata = { title: "NT objektai" };

export default async function ListingsPage({
  searchParams,
}: {
  searchParams: Promise<{
    scope?: string;
    lat?: string;
    lon?: string;
    radius?: string;
    addr?: string;
  }>;
}) {
  const { scope, lat, lon, radius, addr } = await searchParams;
  // A broker's own objects are what they came for; the whole agency is one
  // click away rather than the other way round.
  const isMine = scope !== "all";
  const radiusCenter =
    lat && lon && radius ? { lat: Number(lat), lon: Number(lon), km: Number(radius) } : null;

  const supabase = await createClient();

  const user = await getAuthUser();

  if (!user) redirect("/login?redirect=/dashboard/listings");

  const profile = await getCurrentProfile();

  if (!profile?.org_id) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-navy-950">NT objektai</h1>
        <p className="mt-2 text-sm text-navy-950/60">
          Turi priklausyti organizacijai, kad galėtum matyti ir kurti objektus.
        </p>
      </div>
    );
  }

  const orgId = profile.org_id;
  const { data: rawListings, error: listingsError } = await selectAllPages((from, to) => {
    let query = supabase
      .from("listings")
      .select(
        "id, title, address, price, area_sqm, rooms, floors_total, deal_type, property_type, status, created_at, updated_at, created_by, editor_ids, country, municipality, settlement, microdistrict, street, house_number, apartment_number, house_number_visible, apartment_number_visible, cover_image_path, lat, lon",
      )
      .eq("org_id", orgId)
      .order("updated_at", { ascending: false })
      .order("id")
      .range(from, to);
    if (isMine) query = query.eq("created_by", user.id);
    return query;
  });

  // Radius search filters/sorts by distance in JS rather than in SQL —
  // there's no PostGIS extension enabled, and a brokerage's listing count
  // is small enough that a haversine pass over the rows costs nothing.
  const listings = radiusCenter
    ? (rawListings ?? [])
        .map((l) => ({
          ...l,
          distanceKm:
            l.lat != null && l.lon != null
              ? haversineKm(radiusCenter.lat, radiusCenter.lon, l.lat, l.lon)
              : null,
        }))
        .filter((l) => l.distanceKm != null && l.distanceKm <= radiusCenter.km)
        .sort((a, b) => (a.distanceKm ?? 0) - (b.distanceKm ?? 0))
    : (rawListings ?? []).map((l) => ({ ...l, distanceKm: null as number | null }));

  if (listingsError) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-navy-950">NT objektai</h1>
        <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          Nepavyko įkelti objektų. Perkrauk puslapį po kelių sekundžių.
        </p>
      </div>
    );
  }

  const pathByListing = Object.fromEntries(
    listings.filter((l) => l.cover_image_path).map((l) => [l.id, l.cover_image_path as string]),
  );

  const creatorIds = Array.from(new Set(listings.map((l) => l.created_by).filter(Boolean)));

  const [thumbnails, { data: creatorRows }] = await Promise.all([
    getThumbnails(supabase, pathByListing),
    creatorIds.length
      ? supabase.from("profiles").select("id, email, full_name").in("id", creatorIds)
      : Promise.resolve({ data: [] }),
  ]);

  const creatorById = Object.fromEntries(
    (creatorRows ?? []).map((c) => [c.id, memberLabel(c.full_name, c.email)]),
  );

  const rows: ListingRow[] = listings.map((l) => ({
    id: l.id as string,
    title: l.title as string,
    location:
      l.property_type === "apartment" || l.property_type === "house"
        ? formatLocation(l, false)
        : ((l.address as string | null) ?? formatLocation(l, false)),
    deal_type: (l.deal_type as string | null) ?? null,
    property_type: l.property_type as string,
    status: l.status as string,
    price: l.price != null ? Number(l.price) : null,
    area_sqm: l.area_sqm != null ? Number(l.area_sqm) : null,
    rooms: l.rooms != null ? Number(l.rooms) : null,
    floors_total: l.floors_total != null ? Number(l.floors_total) : null,
    updated_at: (l.updated_at as string | null) ?? (l.created_at as string | null),
    created_by: (l.created_by as string | null) ?? null,
    creatorLabel: l.created_by ? (creatorById[l.created_by as string] ?? null) : null,
    thumbnail: thumbnails[l.id as string] ?? null,
    distanceKm: l.distanceKm,
  }));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-navy-950">
            {isMine ? "Mano NT objektai" : "Visi NT objektai"}
          </h1>
          <p className="mt-1 text-sm text-navy-950/60">
            {isMine
              ? "Objektai, kuriuos sukūrei tu."
              : "Visi organizacijos objektai."}
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <div className="tab-group">
            <Link
              href={{ pathname: "/dashboard/listings" }}
              className={`tab ${isMine ? "tab-active" : ""}`}
            >
              Mano
            </Link>
            <Link
              href={{ pathname: "/dashboard/listings", query: { scope: "all" } }}
              className={`tab ${!isMine ? "tab-active" : ""}`}
            >
              Visi
            </Link>
          </div>
          <Link href="/dashboard/listings/map" className="btn-secondary">
            Žemėlapis
          </Link>
          <Link href="/dashboard/listings/new" className="btn-primary">
            + Naujas objektas
          </Link>
        </div>
      </div>

      <RadiusSearchBox defaultAddress={addr} />

      {radiusCenter && (
        <p className="text-sm text-navy-950/60">
          Rodomi objektai iki {radiusCenter.km} km nuo pažymėto taško
          {addr ? ` („${addr}")` : ""}.
        </p>
      )}

      <ListingsTable rows={rows} />
    </div>
  );
}
