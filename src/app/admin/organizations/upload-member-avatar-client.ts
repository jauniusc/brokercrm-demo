import { assertValidUpload, storageErrorMessage, imageExtension } from "@/lib/upload-validation";

// Uploads directly from the browser to Supabase Storage, same pattern as
// listing photos/documents and a user's own avatar — avoids routing the
// file body through a Server Action. Writing into another user's avatar
// folder only works here because of the "Platform admins manage all
// avatars" storage policy; the caller must actually be a platform admin.
export async function uploadMemberAvatar(memberId: string, file: File) {
  assertValidUpload(file, "avatar");

  // Loaded on first upload rather than with every page that can upload.
  const { createClient } = await import("@/lib/supabase/client");
  const supabase = createClient();

  const extension = imageExtension(file);
  const path = `${memberId}/avatar-${Date.now()}.${extension}`;

  const { error } = await supabase.storage
    .from("avatars")
    .upload(path, file, { contentType: file.type, upsert: true });

  if (error) throw new Error(storageErrorMessage(error.message));

  const { data: publicUrl } = supabase.storage.from("avatars").getPublicUrl(path);
  return publicUrl.publicUrl;
}
