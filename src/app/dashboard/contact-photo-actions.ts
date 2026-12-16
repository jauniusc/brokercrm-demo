"use server";

import { revalidatePath } from "next/cache";
import { getAuthUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { dbError } from "@/lib/db-error";
import { toActionResult, type ActionResult } from "@/lib/action-result";

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * Points a client or a specialist at the photo just uploaded for them, or
 * clears it. The file itself lives in the private `contact-photos` bucket,
 * whose own policy already restricts writes to the owning organization —
 * this only records where it is.
 */
export async function setContactPhoto(
  kind: "client" | "partner",
  contactId: string,
  path: string | null,
): Promise<ActionResult> {
  return toActionResult(async () => {
    const supabase = await createClient();
    const user = await getAuthUser();
    if (!user) throw new Error("Reikia prisijungti.");

    const { data: profile } = await supabase.from("profiles").select("org_id").eq("id", user.id).single();
    const orgId = profile?.org_id as string | undefined;
    if (!orgId) throw new Error("Paskyra nepriklauso jokiai organizacijai.");

    if (!UUID_RE.test(contactId)) throw new Error("Neteisingas kontakto ID.");
    // The path must be this contact's own file in this organization's
    // folder — the same rule the storage policy enforces on the upload.
    if (path !== null && !path.startsWith(`${orgId}/${contactId}-`)) {
      throw new Error("Neteisingas failo kelias.");
    }

    const table = kind === "client" ? "clients" : "partners";
    const { data, error } = await supabase
      .from(table)
      .update({ photo_path: path })
      .eq("id", contactId)
      .select("id");

    if (error) throw dbError(error);
    if (!data || data.length === 0) throw new Error("Neturi teisės keisti šio kontakto.");

    revalidatePath("/dashboard/clients", "layout");
    revalidatePath("/dashboard/partners");
    revalidatePath("/dashboard/tasks");
  });
}
