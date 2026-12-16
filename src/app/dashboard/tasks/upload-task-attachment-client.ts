import { assertValidUpload, storageErrorMessage, safeStorageFileName } from "@/lib/upload-validation";

// Uploads directly from the browser to Supabase Storage, same pattern as
// listing photos/documents — avoids routing the file body through a
// Server Action. A task can have any number of attachments, so filenames
// are prefixed with a timestamp to avoid collisions rather than being
// slotted into fixed categories the way listing documents are.
export async function uploadTaskAttachment(orgId: string, taskId: string, file: File) {
  assertValidUpload(file, "task-attachment");

  // Loaded on first upload rather than with every page that can upload.
  const { createClient } = await import("@/lib/supabase/client");
  const supabase = createClient();

  const safeName = safeStorageFileName(file.name);
  const path = `${orgId}/${taskId}/${Date.now()}-${safeName}`;

  const { error } = await supabase.storage
    .from("task-attachments")
    .upload(path, file, { contentType: file.type });

  if (error) throw new Error(storageErrorMessage(error.message));
}

// The uploaded filename is prefixed with a timestamp to guarantee
// uniqueness — strip it back off for display.
export function displayAttachmentName(fileName: string) {
  return fileName.replace(/^\d+-/, "");
}
