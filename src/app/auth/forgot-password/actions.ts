"use server";

import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { authConfirmLink, requestOrigin } from "@/lib/auth-links";
import { toActionResult, type ActionResult } from "@/lib/action-result";
import { allowPasswordResetMail } from "@/lib/password-reset-limit";
import { DEMO_DISABLED_MESSAGE, DEMO_MODE } from "@/lib/demo";

export async function requestPasswordReset(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    if (DEMO_MODE) throw new Error(DEMO_DISABLED_MESSAGE);

    const email = String(formData.get("email") ?? "").trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254) {
      throw new Error("Įvesk savo el. pašto adresą.");
    }

    const admin = createAdminClient();

    // Throttled per address and overall (see password-reset-limit.ts). A
    // throttled request looks exactly like a sent one, so the form can't be
    // used to probe which addresses have accounts either.
    if (!(await allowPasswordResetMail(admin, email))) return;

    const { data, error } = await admin.auth.admin.generateLink({ type: "recovery", email });

    // Whether an account exists is never revealed: the page shows the same
    // confirmation either way.
    if (error || !data.properties?.hashed_token) return;

    const link = authConfirmLink(await requestOrigin(), data.properties.hashed_token, "recovery");

    try {
      await sendEmail({
        to: email,
        subject: "Slaptažodžio atkūrimas — Broker CRM",
        html: `
          <p>Sveiki,</p>
          <p>Gavome prašymą atkurti jūsų „Broker CRM" slaptažodį.</p>
          <p><a href="${link}">Nustatyti naują slaptažodį</a></p>
          <p>Nuoroda vienkartinė ir galioja ribotą laiką. Jei šio prašymo nesiuntėte, laišką galite ignoruoti.</p>
        `,
      });
    } catch (err) {
      console.error("Password reset email failed:", err);
    }
  });
}
