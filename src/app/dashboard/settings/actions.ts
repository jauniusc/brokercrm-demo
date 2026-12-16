"use server";

import { dbError } from "@/lib/db-error";

import { getAuthUser } from "@/lib/auth";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { toActionResult, type ActionResult } from "@/lib/action-result";
import { normalizePhone } from "@/lib/phone";
import { isOwnAvatarUrl } from "@/lib/avatar-url";

export async function disconnectGoogleCalendar() {
  const supabase = await createClient();

  const { error } = await supabase.rpc("clear_google_calendar_tokens");

  if (error) throw dbError(error);

  revalidatePath("/dashboard/settings");
  revalidatePath("/dashboard");
}

// Goes through a security-definer RPC rather than a plain table update:
// profiles has no self-UPDATE RLS policy (only platform admins can UPDATE
// arbitrary rows), so a direct .update() here would silently affect 0 rows.
// The RPC is scoped to just this one column so a user can't use the same
// path to rewrite their own role, org_id, or is_platform_admin flag.
export async function updateProfileName(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const supabase = await createClient();

    const user = await getAuthUser();

    if (!user) throw new Error("Neprisijungęs.");

    const fullName = String(formData.get("full_name") ?? "").trim().slice(0, 120) || null;

    const { error } = await supabase.rpc("update_own_full_name", { p_full_name: fullName });

    if (error) throw dbError(error);

    revalidatePath("/dashboard/settings");
    revalidatePath("/dashboard", "layout");
  });
}

// Bio/phone/specializations/languages/testimonials — same scoped-RPC
// pattern as updateProfileName, bundled into one call since they're all
// edited together on the same settings card.
export async function updateProfileDetails(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const supabase = await createClient();

    const user = await getAuthUser();

    if (!user) throw new Error("Neprisijungęs.");

    const bio = String(formData.get("bio") ?? "").trim().slice(0, 2000) || null;
    const phone = normalizePhone(String(formData.get("phone") ?? ""));

    const specializations = formData.getAll("specializations").map(String).filter(Boolean);

    const languages = Array.from(
      new Set(
        String(formData.get("languages") ?? "")
          .split(",")
          .map((l) => l.trim())
          .filter(Boolean),
      ),
    );

    const testimonialAuthors = formData.getAll("testimonial_author").map(String);
    const testimonialTexts = formData.getAll("testimonial_text").map(String);
    const testimonials = testimonialAuthors
      .map((author, i) => ({ author: author.trim(), text: (testimonialTexts[i] ?? "").trim() }))
      .filter((t) => t.author || t.text);

    const { error } = await supabase.rpc("update_own_profile_details", {
      p_bio: bio,
      p_phone: phone,
      p_specializations: specializations.length > 0 ? specializations : null,
      p_languages: languages.length > 0 ? languages : null,
      p_testimonials: testimonials.length > 0 ? testimonials : null,
    });

    if (error) throw dbError(error);

    revalidatePath("/dashboard/settings");
    revalidatePath("/dashboard", "layout");
  });
}

// Appended to every listing description the AI writes (see
// listings/ai-actions.ts) — same scoped-RPC pattern as the fields above.
export async function updateListingSignature(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const supabase = await createClient();

    const user = await getAuthUser();

    if (!user) throw new Error("Neprisijungęs.");

    const signature = String(formData.get("listing_signature") ?? "").trim().slice(0, 1000) || null;

    const { error } = await supabase.rpc("update_own_listing_signature", { p_signature: signature });

    if (error) {
      // PostgREST's code for "function not found" — the migration adding
      // it hasn't been applied to this database yet.
      if (error.code === "PGRST202") {
        throw new Error("Parašo funkcija dar neįdiegta duomenų bazėje — pritaikykite naujausią migraciją.");
      }
      throw dbError(error);
    }

    revalidatePath("/dashboard/settings");
  });
}

// Called after the avatar file itself is uploaded directly to Storage from
// the browser (same pattern as listing photos/documents) — this just
// persists the resulting public URL onto the profile row, via the same
// kind of scoped RPC as updateProfileName above.
export async function updateAvatarUrl(url: string): Promise<ActionResult> {
  return toActionResult(async () => {
    const supabase = await createClient();

    const user = await getAuthUser();

    if (!user) throw new Error("Neprisijungęs.");
    if (!isOwnAvatarUrl(url, user.id)) throw new Error("Netinkama nuotraukos nuoroda.");

    const { error } = await supabase.rpc("update_own_avatar_url", { p_avatar_url: url });

    if (error) throw dbError(error);

    revalidatePath("/dashboard/settings");
    revalidatePath("/dashboard", "layout");
  });
}
