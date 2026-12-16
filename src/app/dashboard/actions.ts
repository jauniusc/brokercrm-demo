"use server";

import { dbError } from "@/lib/db-error";

import { getAuthUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export async function switchOrganization(formData: FormData) {
  const supabase = await createClient();

  const user = await getAuthUser();

  if (!user) redirect("/login");

  const orgId = String(formData.get("org_id") ?? "");
  if (!orgId) return;

  const { error } = await supabase.rpc("switch_active_organization", {
    target_org_id: orgId,
  });

  if (error) throw dbError(error);

  revalidatePath("/dashboard");
  redirect("/dashboard");
}
