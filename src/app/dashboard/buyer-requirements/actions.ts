"use server";

import { dbError } from "@/lib/db-error";

import { getAuthUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { toActionResult, type ActionResult } from "@/lib/action-result";

async function requireOrgMember() {
  const supabase = await createClient();

  const user = await getAuthUser();

  if (!user) redirect("/login?redirect=/dashboard/buyer-requirements");

  const { data: profile } = await supabase
    .from("profiles")
    .select("org_id")
    .eq("id", user.id)
    .single();

  if (!profile?.org_id) {
    throw new Error("Paskyra nepriklauso jokiai organizacijai.");
  }

  return { supabase, user, orgId: profile.org_id as string };
}

function optionalText(formData: FormData, name: string) {
  return String(formData.get(name) ?? "").trim() || null;
}

// Money and sizes are never negative — a stray minus is dropped rather
// than stored, whatever the browser let through.
function optionalNumber(formData: FormData, name: string) {
  const raw = String(formData.get(name) ?? "").trim();
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function multiSelect(formData: FormData, name: string) {
  const values = Array.from(new Set(formData.getAll(name).map(String))).filter(Boolean);
  return values.length > 0 ? values : null;
}

const DEAL_TYPES = new Set(["pirkimas", "nuoma"]);
const STATUSES = new Set(["active", "archived", "found"]);

function fieldsFromForm(formData: FormData) {
  const dealType = String(formData.get("deal_type") ?? "pirkimas");
  return {
    title: String(formData.get("title") ?? "").trim(),
    client_id: optionalText(formData, "client_id"),
    is_shared: formData.get("is_shared") === "on",
    deal_type: DEAL_TYPES.has(dealType) ? dealType : "pirkimas",
    property_main: optionalText(formData, "property_main"),
    property_subtypes: multiSelect(formData, "property_subtypes"),
    property_type: optionalText(formData, "property_type"),
    country: optionalText(formData, "country"),
    city: optionalText(formData, "city"),
    district: optionalText(formData, "district"),
    street: optionalText(formData, "street"),
    locations: optionalText(formData, "locations"),
    comment: optionalText(formData, "comment"),
    urgency: optionalText(formData, "urgency"),
    period_from: optionalText(formData, "period_from"),
    period_to: optionalText(formData, "period_to"),
    area_min: optionalNumber(formData, "area_min"),
    area_max: optionalNumber(formData, "area_max"),
    price_min: optionalNumber(formData, "price_min"),
    price_max: optionalNumber(formData, "price_max"),
    rooms: optionalText(formData, "rooms"),
    heating: optionalText(formData, "heating"),
    finishing: optionalText(formData, "finishing"),
    building_type: optionalText(formData, "building_type"),
  };
}

function revalidateBuyerRequirementPaths() {
  revalidatePath("/dashboard/buyer-requirements");
}

export async function createBuyerRequirement(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase, user, orgId } = await requireOrgMember();

    const fields = fieldsFromForm(formData);
    if (!fields.title) throw new Error("Pavadinimas privalomas.");

    const { error } = await supabase.from("buyer_requirements").insert({
      org_id: orgId,
      created_by: user.id,
      ...fields,
    });

    if (error) throw dbError(error);

    revalidateBuyerRequirementPaths();
  });
}

export async function updateBuyerRequirement(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase } = await requireOrgMember();

    const id = String(formData.get("id") ?? "");
    if (!id) throw new Error("Trūksta įrašo ID.");

    const fields = fieldsFromForm(formData);
    if (!fields.title) throw new Error("Pavadinimas privalomas.");

    const { data: updated, error } = await supabase
      .from("buyer_requirements")
      .update(fields)
      .eq("id", id)
      .select("id");

    if (error) throw dbError(error);
    if (!updated?.length) throw new Error("Neturi teisės keisti šio poreikio.");

    revalidateBuyerRequirementPaths();
    revalidatePath(`/dashboard/buyer-requirements/${id}`);
  });
}

/** The comment, rewritten from the requirement's own page. */
export async function updateRequirementComment(id: string, comment: string) {
  const { supabase } = await requireOrgMember();
  if (!id) return { error: "Trūksta įrašo ID." };

  const { error } = await supabase
    .from("buyer_requirements")
    .update({ comment: comment.trim() || null })
    .eq("id", id);

  if (error) return { error: dbError(error).message };

  revalidateBuyerRequirementPaths();
  revalidatePath(`/dashboard/buyer-requirements/${id}`);
  return {};
}

export async function archiveBuyerRequirement(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase } = await requireOrgMember();

    const id = String(formData.get("id") ?? "");
    const status = String(formData.get("status") ?? "archived");
    if (!id) return;
    if (!STATUSES.has(status)) throw new Error("Netinkama būsena.");

    const { data: updated, error } = await supabase
      .from("buyer_requirements")
      .update({ status })
      .eq("id", id)
      .select("id");

    if (error) throw dbError(error);
    if (!updated?.length) throw new Error("Neturi teisės keisti šio poreikio.");

    revalidateBuyerRequirementPaths();
    revalidatePath(`/dashboard/buyer-requirements/${id}`);
  });
}

export async function deleteBuyerRequirement(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase } = await requireOrgMember();

    const id = String(formData.get("id") ?? "");
    if (!id) return;

    const { data: deleted, error } = await supabase
      .from("buyer_requirements")
      .delete()
      .eq("id", id)
      .select("id");
    if (error) throw dbError(error);
    if (!deleted?.length) throw new Error("Neturi teisės ištrinti šio poreikio.");

    revalidateBuyerRequirementPaths();
  });
}

/**
 * The object was found: the requirement closes with the commission it
 * brought, and remembers which listing answered it.
 */
export async function closeRequirementAsFound(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase } = await requireOrgMember();

    const id = String(formData.get("id") ?? "");
    if (!id) throw new Error("Trūksta įrašo ID.");

    const listingId = optionalText(formData, "matched_listing_id");
    const commission = optionalNumber(formData, "commission_amount");

    const { data: updated, error } = await supabase
      .from("buyer_requirements")
      .update({
        status: "found",
        matched_listing_id: listingId,
        commission_amount: commission,
        closed_at: new Date().toISOString(),
      })
      .eq("id", id)
      .select("id");

    if (error) throw dbError(error);
    if (!updated?.length) throw new Error("Neturi teisės keisti šio poreikio.");

    revalidateBuyerRequirementPaths();
    revalidatePath(`/dashboard/buyer-requirements/${id}`);
    revalidatePath("/dashboard/listings");
  });
}

/**
 * Sold: the object records who bought it and which requirement that
 * answered, goes to the archive, and closes that requirement as found.
 * The contact and the requirement are both optional — sometimes you only
 * want the object off the list.
 */
export async function markListingSold(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase } = await requireOrgMember();

    const listingId = String(formData.get("listing_id") ?? "");
    if (!listingId) throw new Error("Trūksta objekto ID.");

    const clientId = optionalText(formData, "sold_to_client_id");
    const requirementId = optionalText(formData, "sold_requirement_id");
    const commission = optionalNumber(formData, "sold_commission");

    const { data: updated, error } = await supabase
      .from("listings")
      .update({
        status: "archived",
        sold_to_client_id: clientId,
        sold_requirement_id: requirementId,
        sold_commission: commission,
        sold_at: new Date().toISOString(),
      })
      .eq("id", listingId)
      .select("id");

    if (error) throw dbError(error);
    if (!updated || updated.length === 0) {
      throw new Error("Neturi teisės keisti šio objekto.");
    }

    if (requirementId) {
      // Best effort: the sale is recorded even if the requirement belongs to
      // a colleague and this broker may not close it.
      const { error: reqError } = await supabase
        .from("buyer_requirements")
        .update({
          status: "found",
          matched_listing_id: listingId,
          commission_amount: commission,
          closed_at: new Date().toISOString(),
        })
        .eq("id", requirementId);
      if (reqError) console.error("Failed to close requirement after sale:", reqError);
    }

    revalidateBuyerRequirementPaths();
    revalidatePath("/dashboard/listings", "layout");
  });
}
