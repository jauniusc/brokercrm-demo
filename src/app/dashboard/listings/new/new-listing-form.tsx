"use client";

import { useRouter } from "next/navigation";
import { createListing, refreshListingCover } from "../actions";
import { ListingForm } from "../listing-form";
import { uploadPhotosToStorage } from "../upload-photos-client";
import { showToast } from "../../toast";

export function NewListingForm({
  locationSuggestions,
}: {
  locationSuggestions?: {
    municipalities: string[];
    settlements: string[];
    microdistricts: string[];
    streets: string[];
  };
}) {
  const router = useRouter();

  async function handleCreate(formData: FormData) {
    const files = formData.getAll("images") as File[];
    formData.delete("images");

    const created = await createListing(formData);
    if (created.error !== undefined) return { error: created.error };

    const { id, orgId } = created;

    // The object exists by now; a photo that fails to upload shouldn't
    // leave the broker on a form that would create it a second time.
    if (files.length > 0) {
      try {
        await uploadPhotosToStorage(orgId, id, files);
        await refreshListingCover(id);
      } catch (err) {
        showToast(
          `Objektas sukurtas, bet nuotraukų įkelti nepavyko: ${err instanceof Error ? err.message : "klaida"}. Įkelk jas objekto puslapyje.`,
          "error",
          { durationMs: 8000 },
        );
      }
    }

    router.push(`/dashboard/listings/${id}`);
  }

  return (
    <ListingForm
      action={handleCreate}
      submitLabel="Sukurti skelbimą"
      showPhotoUpload
      locationSuggestions={locationSuggestions}
    />
  );
}
