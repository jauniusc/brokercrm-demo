"use server";

import { dbError } from "@/lib/db-error";

import { getAuthUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { toActionResult, type ActionResult } from "@/lib/action-result";
import { normalizePhone } from "@/lib/phone";

async function requireOrgMember() {
  const supabase = await createClient();

  const user = await getAuthUser();

  if (!user) redirect("/login?redirect=/dashboard/partners");

  const { data: profile } = await supabase
    .from("profiles")
    .select("org_id")
    .eq("id", user.id)
    .single();

  if (!profile?.org_id) throw new Error("Paskyra nepriklauso jokiai organizacijai.");

  return { supabase, user, orgId: profile.org_id as string };
}

function optionalText(formData: FormData, name: string) {
  return String(formData.get(name) ?? "").trim() || null;
}

// Row-level security refuses an insert/upsert with this error code (and an
// update/delete by returning no rows) — both become one plain message.
const isPermissionError = (error: { code?: string } | null) => error?.code === "42501";

const PARTNER_AUTHOR_ONLY = "Partnerį redaguoti ar ištrinti gali tik jį pridėjęs narys arba savininkas.";
const CHECKLIST_EDITORS_ONLY = "Paslaugų sąrašą keisti gali tik objekto kūrėjas ir jo redaktoriai.";

function revalidatePartnerPaths() {
  revalidatePath("/dashboard/partners");
  revalidatePath("/dashboard/listings", "layout");
}

export async function createPartner(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase, user, orgId } = await requireOrgMember();

    const name = String(formData.get("name") ?? "").trim();
    const category = String(formData.get("category") ?? "").trim();
    if (!name || !category) throw new Error("Vardas ir kategorija privalomi.");

    const { error } = await supabase.from("partners").insert({
      org_id: orgId,
      created_by: user.id,
      name,
      category,
      phone: normalizePhone(optionalText(formData, "phone")),
      email: optionalText(formData, "email"),
      company: optionalText(formData, "company"),
      notes: optionalText(formData, "notes"),
    });

    if (error) throw dbError(error);

    revalidatePartnerPaths();
  });
}

export async function updatePartner(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase } = await requireOrgMember();

    const id = String(formData.get("id") ?? "");
    const name = String(formData.get("name") ?? "").trim();
    const category = String(formData.get("category") ?? "").trim();
    if (!id || !name || !category) throw new Error("Vardas ir kategorija privalomi.");

    const { data: updated, error } = await supabase
      .from("partners")
      .update({
        name,
        category,
        phone: normalizePhone(optionalText(formData, "phone")),
        email: optionalText(formData, "email"),
        company: optionalText(formData, "company"),
        notes: optionalText(formData, "notes"),
      })
      .eq("id", id)
      .select("id");

    if (error) throw dbError(error);
    if (!updated || updated.length === 0) throw new Error(PARTNER_AUTHOR_ONLY);

    revalidatePartnerPaths();
  });
}

export async function deletePartner(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase } = await requireOrgMember();

    const id = String(formData.get("id") ?? "");
    if (!id) return;

    const { data: deleted, error } = await supabase
      .from("partners")
      .delete()
      .eq("id", id)
      .select("id");

    if (error) throw dbError(error);
    if (!deleted || deleted.length === 0) throw new Error(PARTNER_AUTHOR_ONLY);

    revalidatePartnerPaths();
  });
}

export async function addPartnerReview(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase, user, orgId } = await requireOrgMember();

    const partnerId = String(formData.get("partner_id") ?? "");
    const rating = Math.round(Number(formData.get("rating") ?? 0));
    if (!partnerId) return;
    if (!(rating >= 1 && rating <= 5)) throw new Error("Įvertinimas turi būti nuo 1 iki 5.");

    const { error } = await supabase.from("partner_reviews").insert({
      org_id: orgId,
      partner_id: partnerId,
      created_by: user.id,
      rating,
      comment: optionalText(formData, "comment"),
    });

    if (error) throw dbError(error);

    revalidatePartnerPaths();
  });
}

// Per-listing checklist actions — items are upserted on toggle/assign
// rather than pre-created, since the fixed 8-category list is defined in
// code (partner-constants.ts), not stored per listing until touched.
export async function setListingServiceItem(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase, orgId } = await requireOrgMember();

    const listingId = String(formData.get("listing_id") ?? "");
    const category = String(formData.get("category") ?? "");
    const item = String(formData.get("item") ?? "");
    if (!listingId || !category || !item) return;

    const done = formData.get("done") === "true";
    const partnerId = optionalText(formData, "partner_id");

    const { data: saved, error } = await supabase
      .from("listing_service_items")
      .upsert(
        { org_id: orgId, listing_id: listingId, category, item, done, partner_id: partnerId },
        { onConflict: "listing_id,category,item" },
      )
      .select("id");

    if (error) {
      if (isPermissionError(error)) throw new Error(CHECKLIST_EDITORS_ONLY);
      throw dbError(error);
    }
    if (!saved || saved.length === 0) throw new Error(CHECKLIST_EDITORS_ONLY);

    revalidatePath(`/dashboard/listings/${listingId}`);
  });
}
