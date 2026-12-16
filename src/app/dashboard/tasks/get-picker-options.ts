import type { createClient } from "@/lib/supabase/server";
import { selectAllPages } from "@/lib/supabase/batch-queries";
import { signContactPhotos } from "../contact-photo-urls";
import type { ContactOption, ListingOption } from "./task-constants";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

type ClientRow = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  company_name: string | null;
  photo_path: string | null;
};
type PartnerRow = { id: string; name: string; category: string; photo_path: string | null };
type ListingRow = { id: string; title: string; cover_image_path: string | null };

/**
 * The contacts, specialists and NT objects a task can be linked to, with
 * their photos — what the task form's pickers offer. Shared by the task
 * list, a task's own page and the calendar, which all show that form.
 *
 * Every list is read whole (page by page), so an agency with more than a
 * thousand contacts still finds the older ones in the picker.
 */
export async function getTaskPickerOptions(supabase: SupabaseServerClient, orgId: string) {
  const [{ data: clientRows }, { data: partnerRows }, { data: listingRows }] = await Promise.all([
    selectAllPages<ClientRow>((from, to) =>
      supabase
        .from("clients")
        .select("id, first_name, last_name, company_name, photo_path")
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
    selectAllPages<PartnerRow>((from, to) =>
      supabase
        .from("partners")
        .select("id, name, category, photo_path")
        .order("name")
        .order("id")
        .range(from, to),
    ),
    // A platform admin's session can read other agencies' objects too, so
    // the organization is filtered explicitly.
    selectAllPages<ListingRow>((from, to) =>
      supabase
        .from("listings")
        .select("id, title, cover_image_path")
        .eq("org_id", orgId)
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
  ]);

  const coverPaths = listingRows
    .map((l) => l.cover_image_path)
    .filter((path): path is string => Boolean(path));

  const [contactPhotos, signedCovers] = await Promise.all([
    signContactPhotos(supabase, [
      ...clientRows.map((c) => c.photo_path),
      ...partnerRows.map((p) => p.photo_path),
    ]),
    coverPaths.length
      ? supabase.storage
          .from("listing-images")
          .createSignedUrls(coverPaths, 3600)
          .then((result) => result.data ?? [])
      : Promise.resolve([] as { path: string | null; signedUrl: string | null }[]),
  ]);

  const coverUrlByPath = new Map(
    signedCovers
      .filter((c) => c.path && c.signedUrl)
      .map((c) => [c.path as string, c.signedUrl as string]),
  );

  const clients: ContactOption[] = clientRows.map((c) => ({
    id: c.id,
    kind: "client",
    label: [c.first_name, c.last_name].filter(Boolean).join(" ") || c.company_name || "Be pavadinimo",
    photoUrl: c.photo_path ? (contactPhotos.get(c.photo_path) ?? null) : null,
  }));

  const partners: ContactOption[] = partnerRows.map((p) => ({
    id: p.id,
    kind: "partner",
    label: `${p.name} · ${p.category}`,
    photoUrl: p.photo_path ? (contactPhotos.get(p.photo_path) ?? null) : null,
  }));

  const listings: ListingOption[] = listingRows.map((l) => ({
    id: l.id,
    label: l.title,
    thumbnailUrl: l.cover_image_path ? (coverUrlByPath.get(l.cover_image_path) ?? null) : null,
  }));

  return { clients, partners, listings };
}
