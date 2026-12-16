"use server";

import { dbError } from "@/lib/db-error";

import { getAuthUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { toActionResult, type ActionResult } from "@/lib/action-result";
import { zonedDateString } from "@/lib/time-zone";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;
type DealType = "sale" | "rent";

async function requireOrgMember() {
  const supabase = await createClient();

  const user = await getAuthUser();

  if (!user) redirect("/login?redirect=/dashboard/deals");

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

function optionalId(formData: FormData, name: string) {
  return String(formData.get(name) ?? "").trim() || null;
}

// Prices, commissions and costs are never negative — a stray minus is
// dropped rather than stored, whatever the browser let through.
function optionalNumber(formData: FormData, name: string) {
  const raw = String(formData.get(name) ?? "").trim();
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function dealTypeField(formData: FormData): DealType {
  return formData.get("deal_type") === "rent" ? "rent" : "sale";
}

// Falls back to today's date in Lithuania — toISOString() gives the UTC
// date, which is still yesterday between midnight and 3 a.m.
function dealDateField(formData: FormData) {
  return String(formData.get("deal_date") ?? "").trim() || zonedDateString();
}

function amountFields(formData: FormData) {
  return {
    final_price: optionalNumber(formData, "final_price"),
    commission_amount: optionalNumber(formData, "commission_amount"),
    investment_amount: optionalNumber(formData, "investment_amount"),
    admin_fee_amount: optionalNumber(formData, "admin_fee_amount"),
    expenses_amount: optionalNumber(formData, "expenses_amount"),
  };
}

// A deal can only close a listing that's still on the market.
const OPEN_LISTING_STATUSES = new Set(["active", "paused", "reserved"]);

function revalidateDealPaths() {
  revalidatePath("/dashboard/deals");
  revalidatePath("/dashboard/listings", "layout");
}

// Through an RPC so an owner or admin recording a broker's deal can mark the
// broker's listing too (they can't edit the listing itself).
function markListingClosed(supabase: SupabaseServerClient, listingId: string, dealType: DealType) {
  return supabase.rpc("set_listing_deal_status", {
    p_listing_id: listingId,
    p_status: dealType === "rent" ? "rented" : "sold",
  });
}

export async function createDeal(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase, user, orgId } = await requireOrgMember();

    const listingId = optionalId(formData, "listing_id");
    const dealType = dealTypeField(formData);

    if (listingId) {
      const { data: listing } = await supabase
        .from("listings")
        .select("status")
        .eq("id", listingId)
        .eq("org_id", orgId)
        .maybeSingle();

      if (!listing) throw new Error("Objektas nerastas.");
      if (!OPEN_LISTING_STATUSES.has(listing.status)) {
        throw new Error("Šis objektas jau parduotas, išnuomotas arba archyvuotas.");
      }
    }

    const { data: deal, error } = await supabase
      .from("deals")
      .insert({
        org_id: orgId,
        created_by: user.id,
        listing_id: listingId,
        client_id: optionalId(formData, "client_id"),
        deal_type: dealType,
        ...amountFields(formData),
        deal_date: dealDateField(formData),
        notes: optionalId(formData, "notes"),
      })
      .select("id")
      .single();

    if (error) throw dbError(error);

    if (listingId) {
      // If the listing can't be marked, the deal is taken back out rather
      // than left pointing at a listing that still shows as available.
      const { error: statusError } = await markListingClosed(supabase, listingId, dealType);
      if (statusError) {
        await supabase.from("deals").delete().eq("id", deal.id);
        throw dbError(statusError);
      }
      revalidatePath(`/dashboard/listings/${listingId}`);
    }

    revalidateDealPaths();
  });
}

export async function updateDeal(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase } = await requireOrgMember();

    const id = String(formData.get("id") ?? "");
    if (!id) throw new Error("Trūksta sandorio ID.");

    const dealType = dealTypeField(formData);

    const { data: previous } = await supabase
      .from("deals")
      .select("deal_type, listing_id")
      .eq("id", id)
      .maybeSingle();

    const { data: updated, error } = await supabase
      .from("deals")
      .update({
        client_id: optionalId(formData, "client_id"),
        deal_type: dealType,
        ...amountFields(formData),
        deal_date: dealDateField(formData),
        notes: optionalId(formData, "notes"),
      })
      .eq("id", id)
      .select("id");

    if (error) throw dbError(error);
    if (!updated || updated.length === 0) {
      throw new Error("Redaguoti galima tik savo sandorius.");
    }

    // Switching a deal between sale and rent switches its listing's status.
    if (previous?.listing_id && previous.deal_type !== dealType) {
      const { error: statusError } = await markListingClosed(supabase, previous.listing_id as string, dealType);
      if (statusError) throw dbError(statusError);
    }

    revalidateDealPaths();
  });
}

export async function deleteDeal(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase } = await requireOrgMember();

    const id = String(formData.get("id") ?? "");
    if (!id) return;

    const { data: deleted, error } = await supabase
      .from("deals")
      .delete()
      .eq("id", id)
      .select("id");

    if (error) throw dbError(error);
    if (!deleted || deleted.length === 0) {
      throw new Error("Ištrinti galima tik savo sandorius.");
    }

    revalidateDealPaths();
  });
}
