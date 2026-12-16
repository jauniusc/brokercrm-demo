"use server";

import { dbError } from "@/lib/db-error";

import { getAuthUser } from "@/lib/auth";
import { redirect, unstable_rethrow } from "next/navigation";
import { revalidatePath } from "next/cache";
import { requestOrigin } from "@/lib/auth-links";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { removeStorageFolder } from "@/lib/storage-folders";
import { parseListingFields } from "./listing-fields";
import { toActionResult, type ActionResult } from "@/lib/action-result";

async function requireOrgMember() {
  const supabase = await createClient();

  const user = await getAuthUser();

  if (!user) redirect("/login?redirect=/dashboard/listings");

  const { data: profile } = await supabase
    .from("profiles")
    .select("org_id, role")
    .eq("id", user.id)
    .single();

  if (!profile?.org_id) {
    throw new Error("Paskyra nepriklauso jokiai organizacijai.");
  }

  return { supabase, user, orgId: profile.org_id as string, role: profile.role as string | null };
}

// Zero rows back from an update means row-level security refused it.
const EDITORS_ONLY =
  "Tai gali daryti tik objekto kūrėjas, jo pridėti redaktoriai ir agentūros savininkas.";

function listingFieldsFromFormData(formData: FormData) {
  const fields = parseListingFields(formData);
  if (!fields.title) throw new Error("Pavadinimas privalomas.");
  return fields;
}

export async function createListing(
  formData: FormData,
): Promise<{ id: string; orgId: string; error?: undefined } | { error: string }> {
  try {
    const { supabase, user, orgId } = await requireOrgMember();
    const fields = listingFieldsFromFormData(formData);

    // The first price-history point is written by a database trigger.
    const { data, error } = await supabase
      .from("listings")
      .insert({ org_id: orgId, created_by: user.id, ...fields })
      .select("id")
      .single();

    if (error) throw dbError(error);

    revalidatePath("/dashboard/listings");

    // Photos are uploaded directly from the browser to Storage afterwards
    // (see upload-photos-client.ts) — bundling them into this request would
    // risk exceeding Vercel's serverless function body-size limit.
    return { id: data.id as string, orgId };
  } catch (err) {
    unstable_rethrow(err);
    console.error("createListing failed:", err);
    return { error: err instanceof Error && err.message ? err.message : "Nepavyko sukurti objekto." };
  }
}

export async function updateListing(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase, orgId } = await requireOrgMember();

    const listingId = String(formData.get("listing_id") ?? "");
    if (!listingId) throw new Error("Trūksta skelbimo ID.");

    const fields = listingFieldsFromFormData(formData);

    // A price change is recorded in the history by a database trigger.
    const { data: updated, error } = await supabase
      .from("listings")
      .update(fields)
      .eq("id", listingId)
      .eq("org_id", orgId)
      .select("id");

    if (error) throw dbError(error);
    if (!updated || updated.length === 0) throw new Error(EDITORS_ONLY);

    revalidatePath("/dashboard/listings");
    revalidatePath(`/dashboard/listings/${listingId}`);
    redirect(`/dashboard/listings/${listingId}`);
  });
}

export async function updateListingStatus(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase, orgId } = await requireOrgMember();

    const listingId = String(formData.get("listing_id") ?? "");
    const status = String(formData.get("status") ?? "");
    if (!listingId || !status) return;

    // archived_at just records when the listing most recently entered the
    // archive, for display — it's cleared on restore.
    const { data: updated, error } = await supabase
      .from("listings")
      .update({ status, archived_at: status === "archived" ? new Date().toISOString() : null })
      .eq("id", listingId)
      .eq("org_id", orgId)
      .select("id");

    if (error) throw dbError(error);
    if (!updated || updated.length === 0) throw new Error(EDITORS_ONLY);

    revalidatePath(`/dashboard/listings/${listingId}`);
    revalidatePath("/dashboard/listings");
  });
}

export async function updateListingEditors(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase, orgId, user, role } = await requireOrgMember();

    const listingId = String(formData.get("listing_id") ?? "");
    if (!listingId) return;

    const isAgencyOwner = role === "owner";

    // Neither the creator nor the agency owner needs an editor entry — both
    // can already edit — so the person saving is never added to the list.
    const editorIds = Array.from(new Set(formData.getAll("editor_ids").map(String)))
      .filter(Boolean)
      .filter((id) => id !== user.id);

    // Editor rights are managed by the listing's creator, or by the agency
    // owner (e.g. handing a departed broker's listings to a colleague).
    let query = supabase
      .from("listings")
      .update({ editor_ids: editorIds.length > 0 ? editorIds : null })
      .eq("id", listingId)
      .eq("org_id", orgId);
    if (!isAgencyOwner) query = query.eq("created_by", user.id);

    const { data: updated, error } = await query.select("id");

    if (error) throw dbError(error);
    if (!updated || updated.length === 0) {
      throw new Error("Redagavimo teises keisti gali tik objekto kūrėjas arba agentūros savininkas.");
    }

    revalidatePath(`/dashboard/listings/${listingId}`);
  });
}

export async function deleteListing(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase, orgId } = await requireOrgMember();

    const listingId = String(formData.get("listing_id") ?? "");
    if (!listingId) return;

    const { data: existing } = await supabase
      .from("listings")
      .select("id")
      .eq("id", listingId)
      .eq("org_id", orgId)
      .maybeSingle();

    if (!existing) throw new Error("Objektas nerastas.");

    // The row goes first: if the database refuses (not the creator), no photo
    // or document has been touched yet.
    const { data: deleted, error } = await supabase
      .from("listings")
      .delete()
      .eq("id", listingId)
      .eq("org_id", orgId)
      .select("id");

    if (error) throw dbError(error);
    if (!deleted || deleted.length === 0) {
      throw new Error("Ištrinti gali tik objekto kūrėjas.");
    }

    // Photos and documents go with the listing. Their storage policies look
    // the listing up, which no longer exists, so they're removed with the
    // service role now that the delete itself has been allowed.
    const admin = createAdminClient();
    await removeStorageFolder(admin, "listing-images", `${orgId}/${listingId}`);
    await removeStorageFolder(admin, "listing-documents", `${orgId}/${listingId}`);

    revalidatePath("/dashboard/listings");
    redirect("/dashboard/listings");
  });
}

export async function generatePublicLink(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase, orgId, user } = await requireOrgMember();

    const listingId = String(formData.get("listing_id") ?? "");
    if (!listingId) return;

    // The public page introduces the listing's broker by name — without one
    // the client would only see a bare e-mail address.
    const { data: listing } = await supabase
      .from("listings")
      .select("created_by")
      .eq("id", listingId)
      .eq("org_id", orgId)
      .maybeSingle();

    if (listing?.created_by) {
      const { data: broker } = await supabase
        .from("profiles")
        .select("full_name")
        .eq("id", listing.created_by)
        .maybeSingle();

      if (!broker?.full_name?.trim()) {
        throw new Error(
          listing.created_by === user.id
            ? "Prieš kuriant viešą nuorodą įrašyk savo vardą Nustatymuose — jį matys klientas."
            : "Objekto brokeris dar neįrašė savo vardo Nustatymuose, todėl viešos nuorodos sukurti negalima.",
        );
      }
    }

    const { data: updated, error } = await supabase
      .from("listings")
      .update({ public_token: crypto.randomUUID() })
      .eq("id", listingId)
      .eq("org_id", orgId)
      .select("id");

    if (error) throw dbError(error);
    if (!updated || updated.length === 0) throw new Error(EDITORS_ONLY);

    revalidatePath(`/dashboard/listings/${listingId}`);
  });
}

export async function revokePublicLink(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase, orgId } = await requireOrgMember();

    const listingId = String(formData.get("listing_id") ?? "");
    if (!listingId) return;

    const { data: updated, error } = await supabase
      .from("listings")
      .update({ public_token: null })
      .eq("id", listingId)
      .eq("org_id", orgId)
      .select("id");

    if (error) throw dbError(error);
    if (!updated || updated.length === 0) throw new Error(EDITORS_ONLY);

    revalidatePath(`/dashboard/listings/${listingId}`);
  });
}

// Where public links point — APP_URL when configured, otherwise the host
// this request came in on (http for any *.localhost during testing).
export async function getOrigin() {
  return requestOrigin();
}

async function syncCoverImage(
  supabase: Awaited<ReturnType<typeof createClient>>,
  orgId: string,
  listingId: string,
) {
  // Sorted by name, so the "0000-" sequence prefix decides the cover. The
  // owner-only _trash folder (an entry without an id) and the temporary
  // names a reorder passes through are never a cover.
  const { data: files } = await supabase.storage
    .from("listing-images")
    .list(`${orgId}/${listingId}`, { limit: 20, sortBy: { column: "name", order: "asc" } });

  const first = (files ?? []).find((file) => file.id !== null && !file.name.startsWith("tmp-"));
  const coverPath = first ? `${orgId}/${listingId}/${first.name}` : null;

  await supabase
    .from("listings")
    .update({ cover_image_path: coverPath })
    .eq("id", listingId)
    .eq("org_id", orgId);
}

export async function refreshListingCover(listingId: string) {
  const { supabase, orgId } = await requireOrgMember();
  await syncCoverImage(supabase, orgId, listingId);
  revalidatePath("/dashboard/listings");
}

// Deleting a photo or document never removes it outright — it's moved into
// a "_trash" folder inside the same listing, invisible to the normal
// gallery/document list (get-listing-images.ts and get-listing-documents.ts
// skip it) but still there. Only the agency owner can restore or
// permanently purge it (see restoreListingImage/purgeListingImage and the
// storage policies in 20261010010000_listing_files_trash_protection.sql) —
// any editor can trash a file, but destroying it for good needs a second,
// more trusted person.
const TRASH_SEGMENT = "_trash";

function requireOwnerRole(role: string | null) {
  if (role !== "owner") {
    throw new Error("Šiukšlinę tvarkyti gali tik agentūros savininkas.");
  }
}

export async function deleteListingImage(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase, orgId } = await requireOrgMember();

    const path = String(formData.get("path") ?? "");
    const listingId = String(formData.get("listing_id") ?? "");
    if (!path || !listingId) return;
    if (!path.startsWith(`${orgId}/${listingId}/`)) {
      throw new Error("Neteisingas failo kelias.");
    }

    const fileName = path.split("/").pop() ?? path;
    const trashPath = `${orgId}/${listingId}/${TRASH_SEGMENT}/${fileName}`;

    const { error } = await supabase.storage.from("listing-images").move(path, trashPath);
    if (error) throw dbError(error);

    await syncCoverImage(supabase, orgId, listingId);

    revalidatePath(`/dashboard/listings/${listingId}`);
    revalidatePath("/dashboard/listings");
  });
}

export async function restoreListingImage(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase, orgId, role } = await requireOrgMember();
    requireOwnerRole(role);

    const path = String(formData.get("path") ?? "");
    const listingId = String(formData.get("listing_id") ?? "");
    const trashPrefix = `${orgId}/${listingId}/${TRASH_SEGMENT}/`;
    if (!path || !listingId || !path.startsWith(trashPrefix)) {
      throw new Error("Neteisingas failo kelias.");
    }

    const destination = `${orgId}/${listingId}/${path.slice(trashPrefix.length)}`;
    const { error } = await supabase.storage.from("listing-images").move(path, destination);
    if (error) throw dbError(error);

    await syncCoverImage(supabase, orgId, listingId);

    revalidatePath(`/dashboard/listings/${listingId}`);
    revalidatePath("/dashboard/listings");
  });
}

export async function purgeListingImage(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase, orgId, role } = await requireOrgMember();
    requireOwnerRole(role);

    const path = String(formData.get("path") ?? "");
    const listingId = String(formData.get("listing_id") ?? "");
    const trashPrefix = `${orgId}/${listingId}/${TRASH_SEGMENT}/`;
    if (!path || !listingId || !path.startsWith(trashPrefix)) {
      throw new Error("Neteisingas failo kelias.");
    }

    const { data: removed, error } = await supabase.storage.from("listing-images").remove([path]);
    if (error) throw dbError(error);
    if (!removed || removed.length === 0) throw new Error("Nepavyko ištrinti visam laikui.");

    revalidatePath(`/dashboard/listings/${listingId}`);
  });
}

export async function deleteListingDocument(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase, orgId } = await requireOrgMember();

    const path = String(formData.get("path") ?? "");
    const listingId = String(formData.get("listing_id") ?? "");
    if (!path || !listingId) return;
    if (!path.startsWith(`${orgId}/${listingId}/`)) {
      throw new Error("Neteisingas failo kelias.");
    }

    const relative = path.slice(`${orgId}/${listingId}/`.length);
    const trashPath = `${orgId}/${listingId}/${TRASH_SEGMENT}/${relative}`;

    const { error } = await supabase.storage.from("listing-documents").move(path, trashPath);
    if (error) throw dbError(error);

    revalidatePath(`/dashboard/listings/${listingId}`);
  });
}

export async function restoreListingDocument(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase, orgId, role } = await requireOrgMember();
    requireOwnerRole(role);

    const path = String(formData.get("path") ?? "");
    const listingId = String(formData.get("listing_id") ?? "");
    const trashPrefix = `${orgId}/${listingId}/${TRASH_SEGMENT}/`;
    if (!path || !listingId || !path.startsWith(trashPrefix)) {
      throw new Error("Neteisingas failo kelias.");
    }

    const destination = `${orgId}/${listingId}/${path.slice(trashPrefix.length)}`;
    const { error } = await supabase.storage.from("listing-documents").move(path, destination);
    if (error) throw dbError(error);

    revalidatePath(`/dashboard/listings/${listingId}`);
  });
}

export async function purgeListingDocument(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase, orgId, role } = await requireOrgMember();
    requireOwnerRole(role);

    const path = String(formData.get("path") ?? "");
    const listingId = String(formData.get("listing_id") ?? "");
    const trashPrefix = `${orgId}/${listingId}/${TRASH_SEGMENT}/`;
    if (!path || !listingId || !path.startsWith(trashPrefix)) {
      throw new Error("Neteisingas failo kelias.");
    }

    const { data: removed, error } = await supabase.storage.from("listing-documents").remove([path]);
    if (error) throw dbError(error);
    if (!removed || removed.length === 0) throw new Error("Nepavyko ištrinti visam laikui.");

    revalidatePath(`/dashboard/listings/${listingId}`);
  });
}

export async function reorderListingImages(
  listingId: string,
  orderedPaths: string[],
) {
  const { supabase, orgId } = await requireOrgMember();

  if (!listingId || orderedPaths.length === 0) return;

  const folder = `${orgId}/${listingId}`;
  if (orderedPaths.some((path) => !path.startsWith(`${folder}/`))) {
    throw new Error("Neteisingas failo kelias.");
  }

  // Storage lists files sorted by name, so display order is controlled by a
  // sequence prefix in the filename. Rename in two passes (via temporary
  // names first) so positions can safely swap without one overwriting
  // another mid-reorder.
  const tempPaths: string[] = [];

  for (const oldPath of orderedPaths) {
    const fileName = oldPath.split("/").pop() ?? oldPath;
    const tempPath = `${folder}/tmp-${crypto.randomUUID()}-${fileName}`;

    const { error } = await supabase.storage
      .from("listing-images")
      .move(oldPath, tempPath);

    if (error) throw dbError(error);
    tempPaths.push(tempPath);
  }

  for (let i = 0; i < tempPaths.length; i++) {
    const tempPath = tempPaths[i];
    const fileName = (tempPath.split("/").pop() ?? tempPath)
      .replace(/^tmp-[0-9a-f-]+-/, "")
      .replace(/^\d{4}-/, "");
    const finalPath = `${folder}/${String(i).padStart(4, "0")}-${fileName}`;

    const { error } = await supabase.storage
      .from("listing-images")
      .move(tempPath, finalPath);

    if (error) throw dbError(error);
  }

  await syncCoverImage(supabase, orgId, listingId);

  revalidatePath(`/dashboard/listings/${listingId}`);
  revalidatePath(`/dashboard/listings/${listingId}/edit`);
  revalidatePath("/dashboard/listings");
}

