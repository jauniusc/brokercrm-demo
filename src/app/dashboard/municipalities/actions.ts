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

  if (!user) redirect("/login?redirect=/dashboard/documents");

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

// Anyone adds; only the author or the owner changes or removes. The
// database answers anyone else with "no rows affected".
const CONTACT_AUTHOR_ONLY = "Kontaktą redaguoti ar ištrinti gali tik jį pridėjęs narys arba savininkas.";
const TEMPLATE_AUTHOR_ONLY = "Šabloną redaguoti ar ištrinti gali tik jį pridėjęs narys arba savininkas.";

function revalidateMunicipalityPaths() {
  revalidatePath("/dashboard/documents");
}

export async function createMunicipalityContact(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase, user, orgId } = await requireOrgMember();

    const municipality = String(formData.get("municipality") ?? "").trim();
    if (!municipality) throw new Error("Savivaldybė privaloma.");

    const { error } = await supabase.from("municipality_contacts").insert({
      org_id: orgId,
      created_by: user.id,
      municipality,
      department: optionalText(formData, "department"),
      contact_name: optionalText(formData, "contact_name"),
      email: optionalText(formData, "email"),
      phone: normalizePhone(optionalText(formData, "phone")),
      notes: optionalText(formData, "notes"),
    });

    if (error) throw dbError(error);

    revalidateMunicipalityPaths();
  });
}

export async function updateMunicipalityContact(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase } = await requireOrgMember();

    const id = String(formData.get("id") ?? "");
    if (!id) throw new Error("Trūksta kontakto ID.");

    const municipality = String(formData.get("municipality") ?? "").trim();
    if (!municipality) throw new Error("Savivaldybė privaloma.");

    const { data: updated, error } = await supabase
      .from("municipality_contacts")
      .update({
        municipality,
        department: optionalText(formData, "department"),
        contact_name: optionalText(formData, "contact_name"),
        email: optionalText(formData, "email"),
        phone: normalizePhone(optionalText(formData, "phone")),
        notes: optionalText(formData, "notes"),
      })
      .eq("id", id)
      .select("id");

    if (error) throw dbError(error);
    if (!updated || updated.length === 0) throw new Error(CONTACT_AUTHOR_ONLY);

    revalidateMunicipalityPaths();
  });
}

export async function deleteMunicipalityContact(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase } = await requireOrgMember();

    const id = String(formData.get("id") ?? "");
    if (!id) return;

    const { data: deleted, error } = await supabase
      .from("municipality_contacts")
      .delete()
      .eq("id", id)
      .select("id");

    if (error) throw dbError(error);
    if (!deleted || deleted.length === 0) throw new Error(CONTACT_AUTHOR_ONLY);

    revalidateMunicipalityPaths();
  });
}

export async function createRequestTemplate(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase, user, orgId } = await requireOrgMember();

    const title = String(formData.get("title") ?? "").trim();
    const body = String(formData.get("body") ?? "").trim();
    if (!title || !body) throw new Error("Pavadinimas ir tekstas privalomi.");

    const { error } = await supabase.from("request_templates").insert({
      org_id: orgId,
      created_by: user.id,
      title,
      body,
      category: optionalText(formData, "category"),
    });

    if (error) throw dbError(error);

    revalidateMunicipalityPaths();
  });
}

export async function updateRequestTemplate(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase } = await requireOrgMember();

    const id = String(formData.get("id") ?? "");
    if (!id) throw new Error("Trūksta šablono ID.");

    const title = String(formData.get("title") ?? "").trim();
    const body = String(formData.get("body") ?? "").trim();
    if (!title || !body) throw new Error("Pavadinimas ir tekstas privalomi.");

    const { data: updated, error } = await supabase
      .from("request_templates")
      .update({ title, body, category: optionalText(formData, "category") })
      .eq("id", id)
      .select("id");

    if (error) throw dbError(error);
    if (!updated || updated.length === 0) throw new Error(TEMPLATE_AUTHOR_ONLY);

    revalidateMunicipalityPaths();
  });
}

export async function deleteRequestTemplate(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase } = await requireOrgMember();

    const id = String(formData.get("id") ?? "");
    if (!id) return;

    const { data: deleted, error } = await supabase
      .from("request_templates")
      .delete()
      .eq("id", id)
      .select("id");

    if (error) throw dbError(error);
    if (!deleted || deleted.length === 0) throw new Error(TEMPLATE_AUTHOR_ONLY);

    revalidateMunicipalityPaths();
  });
}
