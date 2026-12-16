import { assertValidUpload, storageErrorMessage, imageExtension } from "@/lib/upload-validation";

// Uploads directly from the browser to Supabase Storage, bypassing our
// Next.js server entirely. Server Actions route their whole payload through
// a Vercel serverless function, which caps request bodies at ~4.5MB — easy
// to exceed with several photos even after compression. A direct-to-Storage
// upload has no such limit and matches the RLS policy that already scopes
// listing-images by org/listing folder.
export async function uploadPhotosToStorage(
  orgId: string,
  listingId: string,
  files: File[],
) {
  const validFiles = files.filter(
    (file) => file instanceof File && file.size > 0,
  );
  if (validFiles.length === 0) return;

  validFiles.forEach((file) => assertValidUpload(file, "listing-image"));

  // Loaded on first upload rather than with every page that can upload.
  const { createClient } = await import("@/lib/supabase/client");
  const supabase = createClient();

  const { data: existing } = await supabase.storage
    .from("listing-images")
    .list(`${orgId}/${listingId}`);

  let sequence = existing?.length ?? 0;

  for (const file of validFiles) {
    const extension = imageExtension(file);
    const prefix = String(sequence).padStart(4, "0");
    const path = `${orgId}/${listingId}/${prefix}-${crypto.randomUUID()}.${extension}`;

    const { error } = await supabase.storage
      .from("listing-images")
      .upload(path, file, { contentType: file.type });

    if (error) throw new Error(storageErrorMessage(error.message));

    sequence++;
  }
}
