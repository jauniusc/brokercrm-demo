import type { createClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

/**
 * Contact photos live in a private bucket, so every place that shows one
 * needs a short-lived signed URL. One batch call covers a whole page.
 */
export async function signContactPhotos(
  supabase: SupabaseServerClient,
  paths: (string | null | undefined)[],
): Promise<Map<string, string>> {
  const unique = Array.from(new Set(paths.filter((p): p is string => Boolean(p))));
  if (unique.length === 0) return new Map();

  const { data } = await supabase.storage.from("contact-photos").createSignedUrls(unique, 3600);

  return new Map(
    (data ?? [])
      .filter((row) => row.path && row.signedUrl)
      .map((row) => [row.path as string, row.signedUrl as string]),
  );
}
