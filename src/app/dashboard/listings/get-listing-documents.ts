import { createClient } from "@/lib/supabase/server";
import { ALL_DOCUMENT_CATEGORIES } from "./document-constants";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type ListingDocumentVersion = {
  category: string;
  path: string;
  fileName: string;
  url: string | null;
  updatedAt: string | null;
};

const CATEGORY_VALUES = new Set<string>(ALL_DOCUMENT_CATEGORIES.map((c) => c.value));

// Every document of a listing, grouped by category, newest first. Uploads
// are stored as <org>/<listing>/<category>/<timestamp>-<file> and never
// overwritten; documents from before versioning sit directly at
// <org>/<listing>/<category>.<ext> and are listed alongside.
export async function getListingDocuments(
  supabase: SupabaseServerClient,
  orgId: string,
  listingId: string,
): Promise<Record<string, ListingDocumentVersion[]>> {
  const root = `${orgId}/${listingId}`;
  const bucket = supabase.storage.from("listing-documents");

  const { data: entries } = await bucket.list(root);
  const found: Omit<ListingDocumentVersion, "url">[] = [];

  await Promise.all(
    (entries ?? []).map(async (entry) => {
      // Storage reports sub-folders as entries without an id.
      if (entry.id === null) {
        if (!CATEGORY_VALUES.has(entry.name)) return;

        const { data: files } = await bucket.list(`${root}/${entry.name}`);
        for (const file of files ?? []) {
          if (file.id === null) continue;
          found.push({
            category: entry.name,
            path: `${root}/${entry.name}/${file.name}`,
            fileName: file.name.replace(/^\d+-/, ""),
            updatedAt: (file.updated_at as string | null) ?? null,
          });
        }
        return;
      }

      const category = entry.name.split(".")[0];
      if (!CATEGORY_VALUES.has(category)) return;
      found.push({
        category,
        path: `${root}/${entry.name}`,
        fileName: entry.name,
        updatedAt: (entry.updated_at as string | null) ?? null,
      });
    }),
  );

  const { data: signed } = found.length
    ? await bucket.createSignedUrls(found.map((doc) => doc.path), 3600)
    : { data: [] };

  const urlByPath = Object.fromEntries(
    (signed ?? []).flatMap((s) => (s.path && s.signedUrl && !s.error ? [[s.path, s.signedUrl]] : [])),
  );

  const byCategory: Record<string, ListingDocumentVersion[]> = {};
  for (const doc of found) {
    (byCategory[doc.category] ??= []).push({ ...doc, url: urlByPath[doc.path] ?? null });
  }
  for (const versions of Object.values(byCategory)) {
    versions.sort((a, b) => (b.updatedAt ?? "").localeCompare(a.updatedAt ?? ""));
  }

  return byCategory;
}

export type TrashedListingDocument = { category: string; path: string; fileName: string; url: string | null };

// Trashed documents (see deleteListingDocument in actions.ts) live at
// <org>/<listing>/_trash/<category>/<file> — same category-subfolder shape
// getListingDocuments already knows how to walk, one level deeper.
export async function getListingDocumentTrash(
  supabase: SupabaseServerClient,
  orgId: string,
  listingId: string,
): Promise<TrashedListingDocument[]> {
  const trashRoot = `${orgId}/${listingId}/_trash`;
  const bucket = supabase.storage.from("listing-documents");

  const { data: categoryEntries } = await bucket.list(trashRoot);
  const found: Omit<TrashedListingDocument, "url">[] = [];

  await Promise.all(
    (categoryEntries ?? [])
      .filter((entry) => entry.id === null)
      .map(async (entry) => {
        const category = entry.name;
        const { data: files } = await bucket.list(`${trashRoot}/${category}`);
        for (const file of files ?? []) {
          if (file.id === null) continue;
          found.push({
            category,
            path: `${trashRoot}/${category}/${file.name}`,
            fileName: file.name.replace(/^\d+-/, ""),
          });
        }
      }),
  );

  if (found.length === 0) return [];

  const { data: signed } = await bucket.createSignedUrls(found.map((doc) => doc.path), 3600);
  const urlByPath = Object.fromEntries(
    (signed ?? []).flatMap((s) => (s.path && s.signedUrl && !s.error ? [[s.path, s.signedUrl]] : [])),
  );

  return found.map((doc) => ({ ...doc, url: urlByPath[doc.path] ?? null }));
}
