"use server";

import { dbError } from "@/lib/db-error";

import { getAuthUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { toActionResult, type ActionResult } from "@/lib/action-result";
import { createAdminClient } from "@/lib/supabase/admin";
import { normalizePhone, phoneKey } from "@/lib/phone";
import { memberLabel } from "../member-label";

async function requireOrgMember() {
  const supabase = await createClient();

  const user = await getAuthUser();

  if (!user) redirect("/login?redirect=/dashboard/clients");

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

function textField(formData: FormData, name: string) {
  return String(formData.get(name) ?? "").trim() || null;
}

// Areas, prices and scores are never negative — a stray minus is dropped
// rather than stored, whatever the browser let through.
function numberField(formData: FormData, name: string) {
  const raw = String(formData.get(name) ?? "").trim();
  if (!raw) return null;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

function dateField(formData: FormData, name: string) {
  return String(formData.get(name) ?? "").trim() || null;
}

function multiSelectField(formData: FormData, name: string): string[] | null {
  const values = Array.from(new Set(formData.getAll(name).map(String))).filter(
    Boolean,
  );
  return values.length > 0 ? values : null;
}

function locationValue(formData: FormData, prefix: string) {
  const value = {
    city: textField(formData, `${prefix}_city`),
    district: textField(formData, `${prefix}_district`),
    village: textField(formData, `${prefix}_village`),
    street: textField(formData, `${prefix}_street`),
  };
  return value.city || value.district || value.village || value.street ? value : {};
}

// Price, size and price-per-unit — the ranges every classification block
// carries, read in one go.
function rangeValues(formData: FormData, prefix: string) {
  return {
    price_min: numberField(formData, `${prefix}_price_min`),
    price_max: numberField(formData, `${prefix}_price_max`),
    area_min: numberField(formData, `${prefix}_area_min`),
    area_max: numberField(formData, `${prefix}_area_max`),
    sqm_min: numberField(formData, `${prefix}_sqm_min`),
    sqm_max: numberField(formData, `${prefix}_sqm_max`),
    price_per_are_min: numberField(formData, `${prefix}_price_per_are_min`),
    price_per_are_max: numberField(formData, `${prefix}_price_per_are_max`),
    price_per_sqm_min: numberField(formData, `${prefix}_price_per_sqm_min`),
    price_per_sqm_max: numberField(formData, `${prefix}_price_per_sqm_max`),
  };
}

function buildClassification(formData: FormData, groups: string[]) {
  const classification: Record<string, unknown> = {};

  if (groups.includes("Ūkininkai")) {
    classification.ukininkai = {
      ...locationValue(formData, "ukininkai"),
      ...rangeValues(formData, "ukininkai"),
      land_type: textField(formData, "ukininkai_land_type"),
      score_min: numberField(formData, "ukininkai_score_min"),
      score_max: numberField(formData, "ukininkai_score_max"),
    };
  }

  if (groups.includes("Miškininkai")) {
    classification.miskininkai = {
      purpose: multiSelectField(formData, "miskininkai_purpose"),
      ...locationValue(formData, "miskininkai"),
      ...rangeValues(formData, "miskininkai"),
      species: multiSelectField(formData, "miskininkai_species"),
      forest_age: textField(formData, "miskininkai_forest_age"),
    };
  }

  if (groups.includes("Gyvenamojo NT supirkėjai")) {
    classification.gyvenamasis = {
      property_types: multiSelectField(formData, "gyvenamasis_property_types"),
      ...locationValue(formData, "gyvenamasis"),
      ...rangeValues(formData, "gyvenamasis"),
      finishing: multiSelectField(formData, "gyvenamasis_finishing"),
    };
  }

  if (groups.includes("NT vystytojai")) {
    const projectCount = numberField(formData, "vystytojai_project_count") ?? 0;
    const projects = [];

    for (let i = 0; i < projectCount; i++) {
      const prefix = `vystytojai_project_${i}`;
      projects.push({
        ...locationValue(formData, prefix),
        ...rangeValues(formData, prefix),
        develops: multiSelectField(formData, `${prefix}_develops`),
        looking_for: multiSelectField(formData, `${prefix}_looking_for`),
        project_residential: multiSelectField(
          formData,
          `${prefix}_project_residential`,
        ),
        project_commercial: multiSelectField(
          formData,
          `${prefix}_project_commercial`,
        ),
      });
    }

    classification.vystytojai = { projects };
  }

  if (groups.includes("Investuotojai")) {
    // Every kind of object an investor is after carries its own district,
    // price and size — one block per ticked type.
    const typeCount = numberField(formData, "investuotojai_type_count") ?? 0;
    const byType = [];

    for (let i = 0; i < typeCount; i++) {
      const prefix = `investuotojai_type_${i}`;
      const type = textField(formData, `${prefix}_name`);
      if (!type) continue;
      byType.push({
        type,
        ...locationValue(formData, prefix),
        ...rangeValues(formData, prefix),
        purpose: multiSelectField(formData, `${prefix}_purpose`),
      });
    }

    classification.investuotojai = {
      ...locationValue(formData, "investuotojai"),
      ...rangeValues(formData, "investuotojai"),
      invest_in: multiSelectField(formData, "investuotojai_invest_in"),
      purpose: multiSelectField(formData, "investuotojai_purpose"),
      by_type: byType.length > 0 ? byType : null,
    };
  }

  if (groups.includes("Verslo / komercinio NT pirkėjai")) {
    classification.verslo = {
      deal_type: textField(formData, "verslo_deal_type"),
      ...locationValue(formData, "verslo"),
      ...rangeValues(formData, "verslo"),
      object_type: textField(formData, "verslo_object_type"),
      needed_for: textField(formData, "verslo_needed_for"),
    };
  }

  return classification;
}

function clientFieldsFromFormData(formData: FormData) {
  // Any group the form offered is valid: the built-in ones and whatever the
  // agency defined for itself (public.contact_groups).
  const validGroups = (multiSelectField(formData, "groups") ?? []).filter(Boolean);

  return {
    client_types: multiSelectField(formData, "client_types"),
    first_name: textField(formData, "first_name"),
    last_name: textField(formData, "last_name"),
    phone: normalizePhone(textField(formData, "phone")),
    email: textField(formData, "email"),
    address: textField(formData, "address"),
    company_name: textField(formData, "company_name"),
    position: textField(formData, "position"),
    birthday: dateField(formData, "birthday"),
    comment: textField(formData, "comment"),
    groups: validGroups.length > 0 ? validGroups : null,
    shared_with: multiSelectField(formData, "shared_with"),
    listing_ids: multiSelectField(formData, "listing_ids"),
    classification: buildClassification(formData, validGroups),
  };
}

// A client without any name can't be told apart in lists — phone and e-mail
// stay optional, the name doesn't.
function assertHasName(fields: {
  first_name: string | null;
  last_name: string | null;
  company_name: string | null;
}) {
  if (!fields.first_name && !fields.last_name && !fields.company_name) {
    throw new Error("Įrašyk kontakto vardą arba įmonės pavadinimą.");
  }
}

export type DuplicateClient = {
  // Only set when this user can open that client.
  id: string | null;
  name: string | null;
  broker: string | null;
  matchedBy: "phone" | "email";
};

type DuplicateCandidate = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  company_name: string | null;
  created_by: string | null;
  phone?: string | null;
};

// Is this phone or e-mail already in the agency? Asked before a new client
// is saved or a lead is converted. It looks through every broker's clients
// (service-role client) because a duplicate usually sits with a colleague;
// clients this user can't open come back without id or name — only whose
// they are, so the two brokers can sort it out.
export async function findDuplicateClients(input: {
  phone?: string | null;
  email?: string | null;
  excludeClientId?: string | null;
}): Promise<DuplicateClient[]> {
  const { supabase, orgId } = await requireOrgMember();

  const email = input.email?.trim() || null;
  const key = phoneKey(input.phone);
  const checkPhone = Boolean(key && key.length >= 8);
  if (!email && !checkPhone) return [];

  const admin = createAdminClient();
  const matches = new Map<string, { row: DuplicateCandidate; matchedBy: "phone" | "email" }>();

  if (email) {
    const { data } = await admin
      .from("clients")
      .select("id, first_name, last_name, company_name, created_by")
      .eq("org_id", orgId)
      .ilike("email", email.replace(/[\\%_]/g, "\\$&"))
      .limit(5);
    for (const row of (data ?? []) as DuplicateCandidate[]) {
      matches.set(row.id, { row, matchedBy: "email" });
    }
  }

  if (checkPhone && key) {
    const { data } = await admin
      .from("clients")
      .select("id, first_name, last_name, company_name, created_by, phone")
      .eq("org_id", orgId)
      .ilike("phone", `%${key.slice(-6)}%`)
      .limit(50);
    for (const row of (data ?? []) as DuplicateCandidate[]) {
      if (phoneKey(row.phone) === key && !matches.has(row.id)) {
        matches.set(row.id, { row, matchedBy: "phone" });
      }
    }
  }

  if (input.excludeClientId) matches.delete(input.excludeClientId);
  if (matches.size === 0) return [];

  const found = [...matches.values()].slice(0, 5);
  const creatorIds = [...new Set(found.map((m) => m.row.created_by).filter((id): id is string => Boolean(id)))];

  const [{ data: visibleRows }, { data: creators }] = await Promise.all([
    supabase.from("clients").select("id").in("id", found.map((m) => m.row.id)),
    creatorIds.length
      ? admin.from("profiles").select("id, full_name, email").in("id", creatorIds)
      : Promise.resolve({ data: [] as { id: string; full_name: string | null; email: string }[] }),
  ]);

  const visible = new Set((visibleRows ?? []).map((r) => r.id as string));
  const creatorById = new Map((creators ?? []).map((c) => [c.id as string, c]));

  return found.map(({ row, matchedBy }) => {
    const canOpen = visible.has(row.id);
    const creator = row.created_by ? creatorById.get(row.created_by) : undefined;
    return {
      id: canOpen ? row.id : null,
      name: canOpen
        ? [row.first_name, row.last_name].filter(Boolean).join(" ") || row.company_name || null
        : null,
      broker: creator ? memberLabel(creator.full_name, creator.email) : null,
      matchedBy,
    };
  });
}

export async function createClientRecord(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase, user, orgId } = await requireOrgMember();
    const fields = clientFieldsFromFormData(formData);
    assertHasName(fields);

    const { data, error } = await supabase
      .from("clients")
      .insert({ org_id: orgId, created_by: user.id, ...fields })
      .select("id")
      .single();

    if (error) throw dbError(error);

    revalidatePath("/dashboard/clients");
    redirect(`/dashboard/clients/${data.id}`);
  });
}

export async function updateClientRecord(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase } = await requireOrgMember();

    const clientId = String(formData.get("client_id") ?? "");
    if (!clientId) throw new Error("Trūksta kliento ID.");

    const fields = clientFieldsFromFormData(formData);
    assertHasName(fields);

    // Zero rows back means the database refused: only the client's creator
    // may edit it (the owner can see every client, but not change them).
    const { data: updated, error } = await supabase
      .from("clients")
      .update(fields)
      .eq("id", clientId)
      .select("id");

    if (error) throw dbError(error);
    if (!updated || updated.length === 0) {
      throw new Error("Redaguoti gali tik klientą sukūręs brokeris.");
    }

    revalidatePath("/dashboard/clients");
    revalidatePath(`/dashboard/clients/${clientId}`);
    redirect(`/dashboard/clients/${clientId}`);
  });
}

export async function deleteClientRecord(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase } = await requireOrgMember();

    const clientId = String(formData.get("client_id") ?? "");
    if (!clientId) return;

    const { data: deleted, error } = await supabase
      .from("clients")
      .delete()
      .eq("id", clientId)
      .select("id");

    if (error) throw dbError(error);
    if (!deleted || deleted.length === 0) {
      throw new Error("Ištrinti gali tik klientą sukūręs brokeris.");
    }

    revalidatePath("/dashboard/clients");
    redirect("/dashboard/clients");
  });
}
