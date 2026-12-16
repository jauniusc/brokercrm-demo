"use server";

import { dbError } from "@/lib/db-error";

import { getAuthUser } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { toActionResult, type ActionResult } from "@/lib/action-result";

export type EntityType = "task" | "listing" | "client" | "document";

const ENTITY_TYPES: readonly string[] = ["task", "listing", "client", "document"];

export type Comment = {
  id: string;
  entity_type: EntityType;
  entity_id: string;
  created_by: string;
  body: string;
  created_at: string;
};

async function requireOrgId() {
  const supabase = await createClient();

  const user = await getAuthUser();

  if (!user) throw new Error("Neprisijungęs.");

  const { data: profile } = await supabase
    .from("profiles")
    .select("org_id")
    .eq("id", user.id)
    .single();

  if (!profile?.org_id) throw new Error("Paskyra nepriklauso jokiai organizacijai.");

  return { supabase, user, orgId: profile.org_id as string };
}

// The path comes from the browser; only dashboard pages are revalidated.
function revalidateIfDashboardPath(path: string) {
  if (path.startsWith("/dashboard/")) revalidatePath(path);
}

export type CommentAuthor = { email: string; full_name: string | null; avatar_url: string | null };

// Comments follow the visibility of what they're attached to (enforced in
// the database), so a private client's thread only reaches people who can
// see that client.
export async function getComments(
  entityType: EntityType,
  entityId: string,
): Promise<{ comments: Comment[]; authors: Record<string, CommentAuthor> }> {
  const { supabase } = await requireOrgId();

  const { data } = await supabase
    .from("comments")
    .select("id, entity_type, entity_id, created_by, body, created_at")
    .eq("entity_type", entityType)
    .eq("entity_id", entityId)
    .order("created_at", { ascending: true });

  const comments = data ?? [];
  const authorIds = Array.from(new Set(comments.map((c) => c.created_by).filter(Boolean)));

  const { data: authorRows } = authorIds.length
    ? await supabase.from("profiles").select("id, email, full_name, avatar_url").in("id", authorIds)
    : { data: [] };

  const authors: Record<string, CommentAuthor> = Object.fromEntries(
    (authorRows ?? []).map((a) => [a.id, { email: a.email, full_name: a.full_name, avatar_url: a.avatar_url }]),
  );

  return { comments, authors };
}

export async function createComment(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase, user, orgId } = await requireOrgId();

    const entityType = String(formData.get("entity_type") ?? "");
    const entityId = String(formData.get("entity_id") ?? "");
    const body = String(formData.get("body") ?? "").trim();
    const path = String(formData.get("revalidate_path") ?? "");

    if (!ENTITY_TYPES.includes(entityType) || !entityId || !body) return;
    if (body.length > 10000) throw new Error("Komentaras per ilgas — daugiausia 10 000 simbolių.");

    const { error } = await supabase.from("comments").insert({
      org_id: orgId,
      entity_type: entityType,
      entity_id: entityId,
      created_by: user.id,
      body,
    });

    if (error) {
      if (error.code === "42501") throw new Error("Komentuoti galima tik tai, ką matai.");
      throw dbError(error);
    }

    revalidateIfDashboardPath(path);
  });
}

export async function deleteComment(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase } = await requireOrgId();

    const commentId = String(formData.get("comment_id") ?? "");
    const path = String(formData.get("revalidate_path") ?? "");
    if (!commentId) return;

    const { data: deleted, error } = await supabase
      .from("comments")
      .delete()
      .eq("id", commentId)
      .select("id");

    if (error) throw dbError(error);
    if (!deleted || deleted.length === 0) {
      throw new Error("Ištrinti gali tik komentaro autorius arba savininkas.");
    }

    revalidateIfDashboardPath(path);
  });
}
