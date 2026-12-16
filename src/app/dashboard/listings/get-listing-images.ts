import { createClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

// A trashed photo (see deleteListingImage in actions.ts) sits under a
// "_trash" sub-folder, which storage.list() reports as a single entry with
// id === null — filtered out here so it never shows in the gallery.
export async function getListingImages(
  supabase: SupabaseServerClient,
  orgId: string,
  listingId: string,
) {
  const { data: files } = await supabase.storage
    .from("listing-images")
    .list(`${orgId}/${listingId}`);

  const paths = (files ?? [])
    .filter((file) => file.id !== null)
    .map((file) => `${orgId}/${listingId}/${file.name}`);
  if (paths.length === 0) return [];

  // One request signs every photo — signing them one by one cost a round
  // trip to Storage per photo on every listing page view.
  const { data: signed } = await supabase.storage.from("listing-images").createSignedUrls(paths, 3600);

  const urlByPath = new Map(
    (signed ?? []).flatMap((s) => (s.path && s.signedUrl && !s.error ? [[s.path, s.signedUrl] as const] : [])),
  );

  return paths.map((path) => ({ path, url: urlByPath.get(path) ?? null }));
}

export type TrashedListingImage = { path: string; fileName: string; url: string | null };

export async function getListingImageTrash(
  supabase: SupabaseServerClient,
  orgId: string,
  listingId: string,
): Promise<TrashedListingImage[]> {
  const { data: files } = await supabase.storage
    .from("listing-images")
    .list(`${orgId}/${listingId}/_trash`);

  const found = (files ?? []).filter((file) => file.id !== null);
  if (found.length === 0) return [];

  const paths = found.map((file) => `${orgId}/${listingId}/_trash/${file.name}`);
  const { data: signed } = await supabase.storage.from("listing-images").createSignedUrls(paths, 3600);

  const urlByPath = Object.fromEntries(
    (signed ?? []).flatMap((s) => (s.path && s.signedUrl && !s.error ? [[s.path, s.signedUrl]] : [])),
  );

  return found.map((file) => {
    const path = `${orgId}/${listingId}/_trash/${file.name}`;
    return { path, fileName: file.name, url: urlByPath[path] ?? null };
  });
}
