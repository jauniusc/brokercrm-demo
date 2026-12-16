"use server";

import { dbError } from "@/lib/db-error";

import { getAuthUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendEmail } from "@/lib/email";
import { authConfirmLink, requestOrigin } from "@/lib/auth-links";
import { isOwnAvatarUrl } from "@/lib/avatar-url";
import { removeStorageFolder } from "@/lib/storage-folders";
import { toActionResult, type ActionResult } from "@/lib/action-result";

type AdminClient = ReturnType<typeof createAdminClient>;

const ORG_ROLES: readonly string[] = ["owner", "admin", "agent"];

// Every bucket where an organization's files live under an <org_id>/ folder.
const ORG_FILE_BUCKETS = ["listing-images", "listing-documents", "task-attachments"];

function escapeHtml(value: string) {
  return value.replace(/[&<>"']/g, (char) => `&#${char.charCodeAt(0)};`);
}

function roleField(formData: FormData) {
  const role = String(formData.get("role") ?? "");
  if (!ORG_ROLES.includes(role)) throw new Error("Neteisinga rolė.");
  return role;
}

async function requirePlatformAdmin() {
  const supabase = await createClient();

  const user = await getAuthUser();

  if (!user) redirect("/login?redirect=/admin");

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_platform_admin")
    .eq("id", user.id)
    .single();

  if (!profile?.is_platform_admin) redirect("/dashboard");

  return user;
}

export async function createOrganization(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const user = await requirePlatformAdmin();

    const name = String(formData.get("name") ?? "").trim();
    if (!name) return;

    const admin = createAdminClient();

    const { error } = await admin
      .from("organizations")
      .insert({ name, created_by: user.id });

    if (error) throw dbError(error);

    revalidatePath("/admin/organizations");
  });
}

export async function updateOrganization(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    await requirePlatformAdmin();

    const orgId = String(formData.get("org_id") ?? "");
    const name = String(formData.get("name") ?? "").trim();
    if (!orgId || !name) return;

    const admin = createAdminClient();

    const { error } = await admin
      .from("organizations")
      .update({ name })
      .eq("id", orgId);

    if (error) throw dbError(error);

    revalidatePath("/admin/organizations");
    revalidatePath(`/admin/organizations/${orgId}`);
  });
}

export async function updateMemberProfile(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    await requirePlatformAdmin();

    const memberId = String(formData.get("member_id") ?? "");
    const orgId = String(formData.get("org_id") ?? "");
    if (!memberId) return;

    const fullName = String(formData.get("full_name") ?? "").trim() || null;

    const admin = createAdminClient();

    const { error } = await admin
      .from("profiles")
      .update({ full_name: fullName })
      .eq("id", memberId);

    if (error) throw dbError(error);

    if (orgId) revalidatePath(`/admin/organizations/${orgId}`);
  });
}

// Called after the avatar file itself is uploaded directly to Storage from
// the browser (same direct-upload pattern used elsewhere) — this just
// persists the resulting public URL onto the target member's profile row.
export async function updateMemberAvatarUrl(
  memberId: string,
  url: string,
  orgId: string,
): Promise<ActionResult> {
  return toActionResult(async () => {
    await requirePlatformAdmin();
    if (!isOwnAvatarUrl(url, memberId)) throw new Error("Netinkama nuotraukos nuoroda.");

    const admin = createAdminClient();

    const { error } = await admin
      .from("profiles")
      .update({ avatar_url: url })
      .eq("id", memberId);

    if (error) throw dbError(error);

    if (orgId) revalidatePath(`/admin/organizations/${orgId}`);
  });
}

export async function deleteOrganization(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    await requirePlatformAdmin();

    const orgId = String(formData.get("org_id") ?? "");
    if (!orgId) return;

    const admin = createAdminClient();

    // All of the agency's files go with it — photos, listing documents and
    // task attachments. Previously only photos were removed, leaving
    // documents with personal data behind in Storage.
    for (const bucket of ORG_FILE_BUCKETS) {
      await removeStorageFolder(admin, bucket, orgId);
    }

    const { error } = await admin
      .from("organizations")
      .delete()
      .eq("id", orgId);

    if (error) throw dbError(error);

    revalidatePath("/admin/organizations");
    redirect("/admin/organizations");
  });
}

function invitationEmailHtml(link: string) {
  return `
    <p>Sveiki,</p>
    <p>Jus pakvietė prisijungti prie „Broker CRM" sistemos.</p>
    <p><a href="${escapeHtml(link)}">Susikurti slaptažodį ir prisijungti</a></p>
    <p>Nuoroda vienkartinė ir galioja ribotą laiką. Jei ji nebegalioja, paprašykite
    administratoriaus atsiųsti naują.</p>
  `;
}

function loginLinkEmailHtml(link: string) {
  return `
    <p>Sveiki,</p>
    <p>Štai nuoroda prisijungti prie „Broker CRM" ir nusistatyti naują slaptažodį:</p>
    <p><a href="${escapeHtml(link)}">Nustatyti slaptažodį</a></p>
    <p>Nuoroda vienkartinė ir galioja ribotą laiką. Jei šio laiško neprašėte, jį galite ignoruoti.</p>
  `;
}

export async function addAccountToOrganization(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    await requirePlatformAdmin();

    const orgId = String(formData.get("org_id") ?? "");
    const email = String(formData.get("email") ?? "")
      .trim()
      .toLowerCase();
    const role = roleField(formData);

    if (!orgId || !email) return;

    const admin = createAdminClient();

    const { data: existing } = await admin
      .from("profiles")
      .select("id, org_id")
      .eq("email", email)
      .maybeSingle();

    let userId = existing?.id as string | undefined;
    // A brand-new (invited) account has no active org yet, so this becomes
    // it by default. An existing account keeps whichever org it's currently
    // working in — they can switch to the new one themselves.
    let makeActive = !existing?.org_id;
    let invitationLink: string | null = null;

    if (!userId) {
      // Creates the account without a password and returns a one-time link;
      // the invitee chooses their own password, so none is ever emailed.
      const { data, error } = await admin.auth.admin.generateLink({ type: "invite", email });

      if (error || !data.user) {
        console.error("Invite link generation failed:", error);
      throw new Error("Nepavyko sukurti paskyros — patikrink el. pašto adresą.");
      }

      userId = data.user.id;
      makeActive = true;
      invitationLink = authConfirmLink(await requestOrigin(), data.properties.hashed_token, "invite");
    }

    const { error: membershipError } = await admin
      .from("org_memberships")
      .upsert(
        { user_id: userId, org_id: orgId, role },
        { onConflict: "user_id,org_id" },
      );

    if (membershipError) throw dbError(membershipError);

    if (makeActive) {
      const { error: activeError } = await admin
        .from("profiles")
        .update({ org_id: orgId, role })
        .eq("id", userId);

      if (activeError) throw dbError(activeError);
    }

    revalidatePath(`/admin/organizations/${orgId}`);

    // Sent last, so a failed email never leaves the account half-added — a
    // fresh link can always be sent from the member's row.
    if (invitationLink) {
      try {
        await sendEmail({
          to: email,
          subject: "Pakvietimas į Broker CRM",
          html: invitationEmailHtml(invitationLink),
        });
      } catch (err) {
        const reason = err instanceof Error ? err.message : "nežinoma klaida";
        throw new Error(
          `Paskyra pridėta, bet kvietimo laiško išsiųsti nepavyko (${reason}). Nario eilutėje spausk „Siųsti prisijungimo nuorodą“.`,
        );
      }
    }
  });
}

// Emails a member a one-time link to sign in and set a new password — for
// a lost invitation, or a forgotten password.
export async function sendLoginLink(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    await requirePlatformAdmin();

    const memberId = String(formData.get("member_id") ?? "");
    if (!memberId) return;

    const admin = createAdminClient();

    const { data: profile } = await admin
      .from("profiles")
      .select("email")
      .eq("id", memberId)
      .maybeSingle();

    if (!profile?.email) throw new Error("Nario el. paštas nerastas.");

    const { data, error } = await admin.auth.admin.generateLink({
      type: "recovery",
      email: profile.email,
    });

    if (error || !data.properties?.hashed_token) {
      console.error("Recovery link generation failed:", error);
    throw new Error("Nepavyko sugeneruoti nuorodos.");
    }

    await sendEmail({
      to: profile.email,
      subject: "Prisijungimas prie Broker CRM",
      html: loginLinkEmailHtml(
        authConfirmLink(await requestOrigin(), data.properties.hashed_token, "recovery"),
      ),
    });
  });
}

// An organization must always keep at least one owner.
async function assertNotLastOwner(admin: AdminClient, membershipId: string) {
  const { data: membership } = await admin
    .from("org_memberships")
    .select("org_id, role")
    .eq("id", membershipId)
    .maybeSingle();

  if (membership?.role !== "owner") return;

  const { count } = await admin
    .from("org_memberships")
    .select("id", { count: "exact", head: true })
    .eq("org_id", membership.org_id)
    .eq("role", "owner");

  if ((count ?? 0) <= 1) {
    throw new Error("Organizacijoje turi likti bent vienas savininkas.");
  }
}

export async function updateMemberRole(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    await requirePlatformAdmin();

    const membershipId = String(formData.get("membership_id") ?? "");
    const orgId = String(formData.get("org_id") ?? "");
    const role = roleField(formData);

    if (!membershipId) return;

    const admin = createAdminClient();

    if (role !== "owner") {
      await assertNotLastOwner(admin, membershipId);
    }

    const { data: membership } = await admin
      .from("org_memberships")
      .select("user_id")
      .eq("id", membershipId)
      .single();

    const { error } = await admin
      .from("org_memberships")
      .update({ role })
      .eq("id", membershipId);

    if (error) throw dbError(error);

    // Keep profiles.role in sync if this org happens to be their active one.
    if (membership) {
      await admin
        .from("profiles")
        .update({ role })
        .eq("id", membership.user_id)
        .eq("org_id", orgId);
    }

    revalidatePath(`/admin/organizations/${orgId}`);
  });
}

// The member's clients, listings, tasks and deals stay in the organization;
// only their access goes.
export async function removeMemberFromOrganization(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    await requirePlatformAdmin();

    const membershipId = String(formData.get("membership_id") ?? "");
    const orgId = String(formData.get("org_id") ?? "");

    if (!membershipId) return;

    const admin = createAdminClient();

    await assertNotLastOwner(admin, membershipId);

    const { data: membership } = await admin
      .from("org_memberships")
      .select("user_id")
      .eq("id", membershipId)
      .single();

    const { error } = await admin
      .from("org_memberships")
      .delete()
      .eq("id", membershipId);

    if (error) throw dbError(error);

    if (membership) {
      const { data: profile } = await admin
        .from("profiles")
        .select("org_id")
        .eq("id", membership.user_id)
        .single();

      // If this was their active org, fall back to another membership (or none).
      if (profile?.org_id === orgId) {
        const { data: another } = await admin
          .from("org_memberships")
          .select("org_id, role")
          .eq("user_id", membership.user_id)
          .limit(1)
          .maybeSingle();

        await admin
          .from("profiles")
          .update({ org_id: another?.org_id ?? null, role: another?.role ?? null })
          .eq("id", membership.user_id);
      }
    }

    revalidatePath(`/admin/organizations/${orgId}`);
  });
}
