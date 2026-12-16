import { assertValidUpload, storageErrorMessage, safeStorageFileName } from "@/lib/upload-validation";

// Uploads directly from the browser to Supabase Storage, same as listing
// photos — avoids routing the file body through a Next.js Server Action
// (Vercel caps those around 4.5MB).
//
// Every upload is a new file at <org>/<listing>/<category>/<timestamp>-<name>
// — an older version is never overwritten, so past versions stay available.
export async function uploadDocumentToStorage(
  orgId: string,
  listingId: string,
  category: string,
  file: File,
) {
  assertValidUpload(file, "listing-document");

  // Loaded on first upload rather than with every page that can upload.
  const { createClient } = await import("@/lib/supabase/client");
  const supabase = createClient();

  const safeName = safeStorageFileName(file.name);
  const path = `${orgId}/${listingId}/${category}/${Date.now()}-${safeName}`;

  const { error } = await supabase.storage
    .from("listing-documents")
    .upload(path, file, { contentType: file.type, upsert: false });

  if (error) throw new Error(storageErrorMessage(error.message));
}
