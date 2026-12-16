import {
  purgeListingDocument,
  purgeListingImage,
  restoreListingDocument,
  restoreListingImage,
} from "./actions";
import { ToastForm } from "../toast-form";
import { ConfirmSubmitButton } from "./confirm-submit-button";
import type { TrashedListingImage } from "./get-listing-images";
import type { TrashedListingDocument } from "./get-listing-documents";

// Only rendered for the agency owner (see [id]/page.tsx) — restoring and
// permanent purging are both owner-only, at the database layer too (see
// 20261010010000_listing_files_trash_protection.sql).
export function ListingTrash({
  listingId,
  images,
  documents,
}: {
  listingId: string;
  images: TrashedListingImage[];
  documents: TrashedListingDocument[];
}) {
  if (images.length === 0 && documents.length === 0) return null;

  return (
    <div className="card p-5">
      <p className="mb-1 text-sm font-semibold text-navy-950">Šiukšlinė</p>
      <p className="mb-3 text-xs text-navy-950/50">
        Ištrintos nuotraukos ir dokumentai lieka čia, kol juos atkuriate arba pašalinate visam laikui.
      </p>

      {images.length > 0 && (
        <div className="mb-4">
          <p className="mb-2 text-xs font-medium text-navy-950/60">Nuotraukos ({images.length})</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {images.map((image) => (
              <div key={image.path} className="space-y-1.5">
                {image.url ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={image.url}
                    alt=""
                    loading="lazy"
                    decoding="async"
                    className="aspect-square w-full rounded-lg object-cover"
                  />
                ) : (
                  <div className="aspect-square w-full rounded-lg bg-navy-900/5" />
                )}
                <div className="flex gap-1.5">
                  <ToastForm action={restoreListingImage} successMessage="Nuotrauka atkurta" className="flex-1">
                    <input type="hidden" name="path" value={image.path} />
                    <input type="hidden" name="listing_id" value={listingId} />
                    <button type="submit" className="btn-secondary btn-sm w-full">
                      Atkurti
                    </button>
                  </ToastForm>
                  <ToastForm action={purgeListingImage} successMessage="Nuotrauka ištrinta visam laikui" className="flex-1">
                    <input type="hidden" name="path" value={image.path} />
                    <input type="hidden" name="listing_id" value={listingId} />
                    <ConfirmSubmitButton
                      confirmText="Nuotrauka bus negrįžtamai ištrinta. Tęsti?"
                      className="btn-danger btn-sm w-full"
                    >
                      Šalinti
                    </ConfirmSubmitButton>
                  </ToastForm>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {documents.length > 0 && (
        <div>
          <p className="mb-2 text-xs font-medium text-navy-950/60">Dokumentai ({documents.length})</p>
          <ul className="divide-y divide-navy-900/[0.06]">
            {documents.map((doc) => (
              <li key={doc.path} className="flex items-center justify-between gap-3 py-2">
                <span className="min-w-0 truncate text-sm text-navy-950/70">{doc.fileName}</span>
                <span className="flex shrink-0 items-center gap-2">
                  <ToastForm action={restoreListingDocument} successMessage="Dokumentas atkurtas">
                    <input type="hidden" name="path" value={doc.path} />
                    <input type="hidden" name="listing_id" value={listingId} />
                    <button type="submit" className="btn-secondary btn-sm">
                      Atkurti
                    </button>
                  </ToastForm>
                  <ToastForm action={purgeListingDocument} successMessage="Dokumentas ištrintas visam laikui">
                    <input type="hidden" name="path" value={doc.path} />
                    <input type="hidden" name="listing_id" value={listingId} />
                    <ConfirmSubmitButton
                      confirmText="Dokumentas bus negrįžtamai ištrintas. Tęsti?"
                      className="btn-danger btn-sm"
                    >
                      Šalinti
                    </ConfirmSubmitButton>
                  </ToastForm>
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
