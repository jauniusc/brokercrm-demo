import { getAuthUser, getCurrentProfile } from "@/lib/auth";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { updateListing } from "../../actions";
import { ListingForm } from "../../listing-form";
import { PhotoManager } from "../../photo-manager";
import { getListingImages } from "../../get-listing-images";
import { getLocationSuggestions } from "../../get-location-suggestions";

export const metadata = { title: "Redaguoti skelbimą" };

export default async function EditListingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const user = await getAuthUser();

  if (!user) redirect(`/login?redirect=/dashboard/listings/${id}/edit`);

  const profile = await getCurrentProfile();

  if (!profile?.org_id) notFound();

  const { data: listing } = await supabase
    .from("listings")
    .select(
      "id, title, description, address, property_type, status, price, area_sqm, rooms, floor, floors_total, year_built, house_number, apartment_number, house_number_visible, apartment_number_visible, building_type, heating_types, finishing_status, window_orientation, deal_type, subtype, energy_class, country, municipality, settlement, microdistrict, street, lat, lon, has_elevator, is_renovated, features, extra_rooms, amenities, security_features, land_area_ares, sold_without_land, nearest_water_body, water_distance_m, water_source, has_solar_panels, created_by, editor_ids",
    )
    .eq("id", id)
    .eq("org_id", profile.org_id)
    .single();

  if (!listing) notFound();

  const editorIds: string[] = listing.editor_ids ?? [];
  // The agency owner may edit every listing (see can_edit_listing).
  const canEdit =
    listing.created_by === user.id || editorIds.includes(user.id) || profile.role === "owner";

  if (!canEdit) redirect(`/dashboard/listings/${id}`);

  const images = await getListingImages(supabase, profile.org_id, listing.id);
  const locationSuggestions = await getLocationSuggestions(
    supabase,
    profile.org_id,
  );

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/dashboard/listings/${listing.id}`}
          className="text-sm font-medium text-navy-950/60 hover:text-navy-950"
        >
          ← Atgal į skelbimą
        </Link>

        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-navy-950">Redaguoti skelbimą</h1>
      </div>

      <ListingForm
        action={updateListing}
        submitLabel="Išsaugoti"
        hiddenFields={[{ name: "listing_id", value: listing.id }]}
        defaultValues={listing}
        locationSuggestions={locationSuggestions}
      />

      <PhotoManager
        orgId={profile.org_id}
        listingId={listing.id}
        images={images}
      />
    </div>
  );
}
