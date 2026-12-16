import Link from "next/link";
import { formatZonedDate } from "@/lib/time-zone";
import { createClient } from "@/lib/supabase/server";
import { createOrganization, deleteOrganization } from "./actions";
import { ConfirmSubmitButton } from "./confirm-submit-button";
import { ToastForm } from "../../dashboard/toast-form";

export const metadata = { title: "Organizacijos" };

export default async function OrganizationsPage() {
  const supabase = await createClient();

  const { data: organizations } = await supabase
    .from("organizations")
    .select("id, name, created_at")
    .order("created_at", { ascending: false });

  return (
    <div className="space-y-8">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-navy-950">
          Organizacijos
        </h1>
        <p className="mt-1 text-sm text-navy-950/60">
          Visos platformos organizacijos.
        </p>
      </div>

      <ToastForm
        action={createOrganization}
        successMessage="Organizacija sukurta"
        className="flex max-w-md gap-2"
      >
        <input
          type="text"
          name="name"
          placeholder="Naujos organizacijos pavadinimas"
          required
          className="field-input"
        />

        <button type="submit" className="btn-primary">
          Sukurti
        </button>
      </ToastForm>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {organizations?.map((org) => (
          <div
            key={org.id}
            className="card flex items-center gap-3 p-4 transition-shadow hover:shadow-md"
          >
            <Link
              href={`/admin/organizations/${org.id}`}
              className="flex min-w-0 flex-1 items-center gap-3"
            >
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-navy-900 text-sm font-extrabold text-white">
                {org.name.charAt(0).toUpperCase()}
              </div>
              <div className="min-w-0">
                <p className="truncate font-semibold text-navy-950">
                  {org.name}
                </p>
                <p className="text-xs text-navy-950/40">
                  {formatZonedDate(org.created_at)}
                </p>
              </div>
            </Link>

            <ToastForm action={deleteOrganization} successMessage="Organizacija ištrinta">
              <input type="hidden" name="org_id" value={org.id} />
              <ConfirmSubmitButton
                confirmText={`Ar tikrai nori ištrinti organizaciją „${org.name}"? Bus ištrinti visi jos skelbimai ir nuotraukos, o nariai neteks priskyrimo šiai organizacijai. Šio veiksmo atšaukti negalima.`}
                className="btn-danger btn-sm shrink-0"
              >
                Ištrinti
              </ConfirmSubmitButton>
            </ToastForm>
          </div>
        ))}

        {organizations?.length === 0 && (
          <div className="card col-span-full p-8 text-center text-sm text-navy-950/50">
            Organizacijų dar nėra.
          </div>
        )}
      </div>
    </div>
  );
}
