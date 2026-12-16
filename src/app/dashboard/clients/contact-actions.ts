"use server";

import { revalidatePath } from "next/cache";
import { getAuthUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dbError } from "@/lib/db-error";
import { toActionResult, type ActionResult } from "@/lib/action-result";
import { selectInChunks } from "@/lib/supabase/batch-queries";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function requireOrgMember() {
  const supabase = await createClient();
  const user = await getAuthUser();
  if (!user) throw new Error("Reikia prisijungti.");

  const { data: profile } = await supabase.from("profiles").select("org_id").eq("id", user.id).single();
  if (!profile?.org_id) throw new Error("Paskyra nepriklauso jokiai organizacijai.");

  return { supabase, user, orgId: profile.org_id as string };
}

/** The NT objects a contact is about, set straight from the contacts list. */
export async function setContactListings(clientId: string, listingIds: string[]): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase } = await requireOrgMember();
    if (!UUID_RE.test(clientId)) throw new Error("Neteisingas kontakto ID.");

    const ids = Array.from(new Set(listingIds.filter((id) => UUID_RE.test(id))));

    const { data, error } = await supabase
      .from("clients")
      .update({ listing_ids: ids.length > 0 ? ids : null })
      .eq("id", clientId)
      .select("id");

    if (error) throw dbError(error);
    if (!data || data.length === 0) throw new Error("Neturi teisės keisti šio kontakto.");

    revalidatePath("/dashboard/clients", "layout");
  });
}

/** Creates a group the agency defines itself, alongside the built-in ones. */
export async function createContactGroup(name: string): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase, user, orgId } = await requireOrgMember();

    const trimmed = name.trim();
    if (!trimmed) throw new Error("Įrašykite grupės pavadinimą.");
    if (trimmed.length > 60) throw new Error("Pavadinimas per ilgas.");

    const { error } = await supabase
      .from("contact_groups")
      .insert({ org_id: orgId, name: trimmed, created_by: user.id });

    // The same group twice is not an error worth stopping on.
    if (error && !error.message.includes("duplicate key")) throw dbError(error);

    revalidatePath("/dashboard/clients", "layout");
  });
}

/**
 * Adds or removes a group on several contacts at once — the "make a list"
 * move: tick the people, pick the group, done.
 */
export async function setGroupOnContacts(
  clientIds: string[],
  group: string,
  mode: "add" | "remove",
): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase } = await requireOrgMember();

    const ids = Array.from(new Set(clientIds.filter((id) => UUID_RE.test(id))));
    if (ids.length === 0) throw new Error("Nepasirinktas nė vienas kontaktas.");
    const name = group.trim();
    if (!name) throw new Error("Pasirinkite grupę.");

    const { data: rows } = await selectInChunks(ids, (chunk) =>
      supabase.from("clients").select("id, groups").in("id", chunk),
    );

    const updates = rows.flatMap((row) => {
      const current = ((row.groups as string[] | null) ?? []).filter(Boolean);
      const next =
        mode === "add"
          ? Array.from(new Set([...current, name]))
          : current.filter((g) => g !== name);
      if (next.length === current.length) return [];
      return [{ id: row.id as string, groups: next.length > 0 ? next : null }];
    });

    // A handful at a time rather than one after another: a list of a few
    // hundred contacts used to take a request per contact, in sequence.
    let changed = 0;
    for (let i = 0; i < updates.length; i += 10) {
      const results = await Promise.all(
        updates.slice(i, i + 10).map((u) =>
          supabase.from("clients").update({ groups: u.groups }).eq("id", u.id).select("id"),
        ),
      );
      for (const { data, error } of results) {
        if (error) throw dbError(error);
        if (data && data.length > 0) changed += 1;
      }
    }

    // Nothing to change (everyone already in, or nobody in) is fine; only
    // a refusal for every contact is an error.
    if (updates.length > 0 && changed === 0) {
      throw new Error("Nepavyko pakeisti — gali trūkti teisių.");
    }

    if (changed === 0) throw new Error("Nepavyko pakeisti — gali trūkti teisių.");

    revalidatePath("/dashboard/clients", "layout");
  });
}

/**
 * Just the comment, saved from wherever the contact is looked at — the
 * one field that gets rewritten after every call, without opening the whole
 * edit form for it.
 */
export async function updateContactComment(clientId: string, comment: string): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase } = await requireOrgMember();
    if (!UUID_RE.test(clientId)) throw new Error("Neteisingas kontakto ID.");

    const trimmed = comment.trim();
    if (trimmed.length > 20000) throw new Error("Komentaras per ilgas.");

    const { data, error } = await supabase
      .from("clients")
      .update({ comment: trimmed || null })
      .eq("id", clientId)
      .select("id");

    if (error) throw dbError(error);
    if (!data || data.length === 0) throw new Error("Komentarą keisti gali tik kontakto savininkas.");

    revalidatePath("/dashboard/clients", "layout");
  });
}
