import { Select } from "@/app/dashboard/select";
import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import {
  addAccountToOrganization,
  deleteOrganization,
  removeMemberFromOrganization,
  sendLoginLink,
  updateMemberRole,
  updateOrganization,
} from "../actions";
import { ConfirmSubmitButton } from "../confirm-submit-button";
import { ToastForm } from "../../../dashboard/toast-form";
import { Avatar } from "../../../dashboard/avatar";
import { MemberProfileEditor } from "../member-profile-editor";

const ROLES = ["owner", "admin", "agent"] as const;

const ROLE_LABELS: Record<(typeof ROLES)[number], string> = {
  owner: "Savininkas",
  admin: "Administratorius",
  agent: "Brokeris",
};

export const metadata = { title: "Organizacija" };

export default async function OrganizationDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const { data: organization } = await supabase
    .from("organizations")
    .select("id, name")
    .eq("id", id)
    .single();

  if (!organization) notFound();

  const { data: memberships, error: membershipsError } = await supabase
    .from("org_memberships")
    .select("id, role, profiles ( id, email, org_id, full_name, avatar_url )")
    .eq("org_id", id);

  const members = (memberships ?? [])
    .map((m) => {
      const profile = m.profiles as unknown as {
        id: string;
        email: string;
        org_id: string | null;
        full_name: string | null;
        avatar_url: string | null;
      } | null;

      return profile
        ? {
            membershipId: m.id as string,
            role: m.role as string | null,
            id: profile.id,
            email: profile.email,
            fullName: profile.full_name,
            avatarUrl: profile.avatar_url,
            isActive: profile.org_id === id,
          }
        : null;
    })
    .filter((m): m is NonNullable<typeof m> => m !== null)
    .sort((a, b) => a.email.localeCompare(b.email));

  return (
    <div className="space-y-8">
      <div>
        <Link
          href="/admin/organizations"
          className="text-sm font-medium text-navy-950/60 hover:text-navy-950"
        >
          ← Atgal į organizacijas
        </Link>

        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-navy-950">
          {organization.name}
        </h1>
        <p className="mt-1 text-sm text-navy-950/60">
          Organizacijos nariai ir rolės.
        </p>
      </div>

      <div className="card max-w-lg space-y-3 p-5">
        <p className="text-sm font-semibold text-navy-950">Pavadinimas</p>

        <ToastForm action={updateOrganization} successMessage="Pavadinimas išsaugotas" className="flex gap-2">
          <input type="hidden" name="org_id" value={organization.id} />

          <input
            type="text"
            name="name"
            defaultValue={organization.name}
            required
            className="field-input flex-1"
          />

          <button type="submit" className="btn-secondary">
            Išsaugoti
          </button>
        </ToastForm>

        <ToastForm action={deleteOrganization} successMessage="Organizacija ištrinta">
          <input type="hidden" name="org_id" value={organization.id} />
          <ConfirmSubmitButton
            confirmText={`Ar tikrai nori ištrinti organizaciją „${organization.name}"? Bus ištrinti visi jos skelbimai, klientai, užduotys, dokumentai ir failai, o nariai neteks priskyrimo šiai organizacijai. Šio veiksmo atšaukti negalima.`}
            className="btn-danger"
          >
            Ištrinti organizaciją
          </ConfirmSubmitButton>
        </ToastForm>
      </div>

      <div className="card max-w-lg space-y-2 p-5">
        <ToastForm
          action={addAccountToOrganization}
          successMessage="Paskyra pridėta"
          className="flex flex-wrap gap-2"
        >
          <input type="hidden" name="org_id" value={organization.id} />

          <input
            type="email"
            name="email"
            placeholder="El. paštas"
            required
            className="field-input flex-1"
          />

          <Select name="role" required defaultValue="agent" className="field-input w-auto">
            {ROLES.map((role) => (
              <option key={role} value={role}>
                {ROLE_LABELS[role]}
              </option>
            ))}
          </Select>

          <button type="submit" className="btn-primary">
            Pridėti
          </button>
        </ToastForm>
        <p className="text-xs text-navy-950/50">
          Naujam nariui el. paštu bus išsiųsta vienkartinė nuoroda susikurti slaptažodį.
        </p>
      </div>

      {membershipsError && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          Nepavyko įkelti narių sąrašo: {membershipsError.message}
        </p>
      )}

      <ul className="card divide-y divide-navy-900/[0.06]">
        {members.map((member) => (
          <li key={member.membershipId} className="space-y-3 p-4">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <Avatar
                  id={member.id}
                  email={member.email}
                  fullName={member.fullName}
                  avatarUrl={member.avatarUrl}
                  size={32}
                />
                <span className="font-medium text-navy-950">
                  {member.email}
                </span>
                {member.isActive && (
                  <span className="badge bg-navy-100 text-navy-800">
                    Aktyvi
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <ToastForm
                  action={updateMemberRole}
                  successMessage="Rolė atnaujinta"
                  className="flex items-center gap-2"
                >
                  <input
                    type="hidden"
                    name="membership_id"
                    value={member.membershipId}
                  />
                  <input type="hidden" name="org_id" value={organization.id} />

                  <Select
                    name="role"
                    defaultValue={member.role ?? "agent"}
                    className="field-input w-auto py-1.5 text-sm"
                  >
                    {ROLES.map((role) => (
                      <option key={role} value={role}>
                        {ROLE_LABELS[role]}
                      </option>
                    ))}
                  </Select>

                  <button type="submit" className="btn-secondary btn-sm">
                    Atnaujinti
                  </button>
                </ToastForm>

                <ToastForm action={sendLoginLink} successMessage="Prisijungimo nuoroda išsiųsta">
                  <input type="hidden" name="member_id" value={member.id} />
                  <button type="submit" className="btn-secondary btn-sm">
                    Siųsti prisijungimo nuorodą
                  </button>
                </ToastForm>

                <ToastForm action={removeMemberFromOrganization} successMessage="Narys pašalintas">
                  <input
                    type="hidden"
                    name="membership_id"
                    value={member.membershipId}
                  />
                  <input type="hidden" name="org_id" value={organization.id} />

                  <ConfirmSubmitButton
                    confirmText={`Pašalinti ${member.email} iš „${organization.name}"? Jo klientai, objektai, užduotys ir sandoriai liks organizacijoje.`}
                    className="btn-danger btn-sm"
                  >
                    Pašalinti
                  </ConfirmSubmitButton>
                </ToastForm>
              </div>
            </div>

            <MemberProfileEditor
              orgId={organization.id}
              memberId={member.id}
              email={member.email}
              fullName={member.fullName}
              avatarUrl={member.avatarUrl}
            />
          </li>
        ))}

        {members.length === 0 && (
          <li className="p-4 text-sm text-navy-950/40">Narių dar nėra.</li>
        )}
      </ul>
    </div>
  );
}
