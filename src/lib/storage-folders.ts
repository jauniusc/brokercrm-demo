import type { SupabaseClient } from "@supabase/supabase-js";

// Removes every file under a Storage folder, nested folders included —
// Storage has no recursive delete. Meant for the service-role client, and
// only after the caller's own permission for the thing being removed has
// already been checked.
export async function removeStorageFolder(
  client: SupabaseClient,
  bucket: string,
  folder: string,
) {
  const { data: entries } = await client.storage.from(bucket).list(folder, { limit: 1000 });
  const files: string[] = [];

  for (const entry of entries ?? []) {
    // Storage reports sub-folders as entries without an id.
    if (entry.id === null) {
      await removeStorageFolder(client, bucket, `${folder}/${entry.name}`);
    } else {
      files.push(`${folder}/${entry.name}`);
    }
  }

  if (files.length > 0) {
    await client.storage.from(bucket).remove(files);
  }
}
