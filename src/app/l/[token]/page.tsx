import { notFound } from "next/navigation";
import { createAdminClient } from "@/lib/supabase/admin";
import { ListingView } from "@/app/dashboard/listings/listing-view";
import { formatPhone } from "@/lib/phone";

const TOKEN_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Paused and archived listings are off the market — an old shared link to
// one shouldn't keep advertising it.
const UNLISTED_STATUSES = new Set(["paused", "archived"]);

// The broker's client sees just the listing title — the "· Broker CRM"
// suffix means nothing to them.
export async function generateMetadata({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!TOKEN_RE.test(token)) return { title: { absolute: "Skelbimas" } };

  const { data } = await createAdminClient()
    .from("listings")
    .select("title, status")
    .eq("public_token", token)
    .maybeSingle();

  const title = data && !UNLISTED_STATUSES.has(data.status) ? data.title : null;
  return { title: { absolute: title || "Skelbimas" } };
}

export default async function PublicListingPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;

  if (!TOKEN_RE.test(token)) notFound();

  // Anonymous visitors have no row-level access to listings at all (a
  // blanket "has a token" policy used to leak every shared listing across
  // orgs). This reads server-side with the service-role client, filtered by
  // the exact share token, selecting only what a public page may show.
  const admin = createAdminClient();

  const { data: listing } = await admin
    .from("listings")
    .select(
      "id, org_id, created_by, title, description, address, property_type, status, price, area_sqm, rooms, floor, floors_total, year_built, house_number, apartment_number, house_number_visible, apartment_number_visible, building_type, heating_types, finishing_status, window_orientation, deal_type, subtype, energy_class, country, municipality, settlement, microdistrict, street, has_elevator, is_renovated, features, extra_rooms, amenities, security_features, land_area_ares, sold_without_land, nearest_water_body, water_distance_m, water_source, has_solar_panels, created_at",
    )
    .eq("public_token", token)
    .maybeSingle();

  if (!listing || UNLISTED_STATUSES.has(listing.status)) notFound();

  // Numbers the broker marked as hidden are dropped before rendering, so
  // they can't end up anywhere in the page output.
  const publicListing = {
    ...listing,
    house_number: listing.house_number_visible ? listing.house_number : null,
    apartment_number: listing.apartment_number_visible ? listing.apartment_number : null,
  };

  const folder = `${listing.org_id}/${listing.id}`;
  const { data: files } = await admin.storage.from("listing-images").list(folder);
  // Sub-folders (the owner-only _trash) come back as entries without an id.
  const paths = (files ?? [])
    .filter((file) => file.id !== null)
    .map((file) => `${folder}/${file.name}`);

  const { data: signed } = paths.length
    ? await admin.storage.from("listing-images").createSignedUrls(paths, 3600)
    : { data: [] };

  const images = (signed ?? []).flatMap((s) =>
    s.path && s.signedUrl && !s.error ? [{ path: s.path, url: s.signedUrl }] : [],
  );

  const { data: broker } = listing.created_by
    ? await admin
        .from("profiles")
        .select("full_name, email, phone")
        .eq("id", listing.created_by)
        .maybeSingle()
    : { data: null };

  return (
    <main className="min-h-screen bg-navy-50 px-4 py-8">
      <div className="mx-auto max-w-4xl space-y-6">
        <div className="flex items-center gap-2">
          <div className="flex h-6 w-6 items-center justify-center rounded-md bg-navy-900 text-[10px] font-extrabold text-white">
            B
          </div>
          <p className="text-sm font-medium text-navy-950/50">
            Broker CRM · skelbimas
          </p>
        </div>

        <ListingView listing={publicListing} images={images} isPublic />

        {broker && (broker.phone || broker.email) && (
          <div className="card flex flex-wrap items-center justify-between gap-3 p-5">
            <div>
              <p className="text-xs font-medium text-navy-950/50">Brokeris</p>
              {/* Never the bare e-mail as a name; new links require one. */}
              {broker.full_name?.trim() && (
                <p className="font-semibold text-navy-950">{broker.full_name}</p>
              )}
            </div>

            <div className="flex flex-wrap gap-2">
              {broker.phone && (
                <a href={`tel:${broker.phone.replace(/[^\d+]/g, "")}`} className="btn-primary">
                  {formatPhone(broker.phone)}
                </a>
              )}
              {broker.email && (
                <a href={`mailto:${broker.email}`} className="btn-secondary">
                  Rašyti el. laišką
                </a>
              )}
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
