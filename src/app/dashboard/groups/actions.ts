"use server";

import { dbError } from "@/lib/db-error";

import { getAuthUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { toActionResult, type ActionResult } from "@/lib/action-result";

async function requireOwnerOrAdmin() {
  const supabase = await createClient();

  const user = await getAuthUser();

  if (!user) redirect("/login?redirect=/dashboard/groups");

  const { data: profile } = await supabase
    .from("profiles")
    .select("org_id, role")
    .eq("id", user.id)
    .single();

  if (!profile?.org_id) {
    throw new Error("Paskyra nepriklauso jokiai organizacijai.");
  }

  if (profile.role !== "owner" && profile.role !== "admin") {
    throw new Error("Tik savininkas arba administratorius gali tvarkyti grupes.");
  }

  return { supabase, user, orgId: profile.org_id as string };
}

export async function createGroup(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase, user, orgId } = await requireOwnerOrAdmin();

    const name = String(formData.get("name") ?? "").trim();
    if (!name) throw new Error("Grupės pavadinimas privalomas.");

    const memberIds = Array.from(
      new Set(formData.getAll("member_ids").map(String).filter(Boolean)),
    );

    const { data: group, error } = await supabase
      .from("groups")
      .insert({ org_id: orgId, name, created_by: user.id })
      .select("id")
      .single();

    if (error) throw dbError(error);

    if (memberIds.length > 0) {
      const { error: memberError } = await supabase
        .from("group_members")
        .insert(memberIds.map((userId) => ({ group_id: group.id, user_id: userId })));

      if (memberError) throw dbError(memberError);
    }

    revalidatePath("/dashboard/groups");
  });
}

export async function updateGroup(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase } = await requireOwnerOrAdmin();

    const groupId = String(formData.get("group_id") ?? "");
    if (!groupId) throw new Error("Trūksta grupės ID.");

    const name = String(formData.get("name") ?? "").trim();
    if (!name) throw new Error("Grupės pavadinimas privalomas.");

    const memberIds = Array.from(
      new Set(formData.getAll("member_ids").map(String).filter(Boolean)),
    );

    const { error } = await supabase
      .from("groups")
      .update({ name })
      .eq("id", groupId);

    if (error) throw dbError(error);

    const { error: deleteError } = await supabase
      .from("group_members")
      .delete()
      .eq("group_id", groupId);

    if (deleteError) throw dbError(deleteError);

    if (memberIds.length > 0) {
      const { error: memberError } = await supabase
        .from("group_members")
        .insert(memberIds.map((userId) => ({ group_id: groupId, user_id: userId })));

      if (memberError) throw dbError(memberError);
    }

    revalidatePath("/dashboard/groups");
  });
}

export async function deleteGroup(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase } = await requireOwnerOrAdmin();

    const groupId = String(formData.get("group_id") ?? "");
    if (!groupId) return;

    const { error } = await supabase.from("groups").delete().eq("id", groupId);
    if (error) throw dbError(error);

    revalidatePath("/dashboard/groups");
  });
}
