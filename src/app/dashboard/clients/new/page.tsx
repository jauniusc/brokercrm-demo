import { getAuthUser, getCurrentProfile } from "@/lib/auth";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { createClientRecord } from "../actions";
import { ClientForm } from "../client-form";
import { getOrgMembers } from "../../get-org-members";
import { selectAllPages } from "@/lib/supabase/batch-queries";

export const metadata = { title: "Naujas kontaktas" };

export default async function NewClientPage() {
  const supabase = await createClient();

  const user = await getAuthUser();

  if (!user) redirect("/login?redirect=/dashboard/clients/new");

  const profile = await getCurrentProfile();

  const [orgMembers, { data: listingRows }, { data: groupRows }] = await Promise.all([
    profile?.org_id ? getOrgMembers(supabase, profile.org_id, user.id) : Promise.resolve([]),
    selectAllPages((from, to) =>
      supabase
        .from("listings")
        .select("id, org_id, title")
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
    supabase.from("contact_groups").select("name").order("name"),
  ]);

  const listings = (listingRows ?? [])
    .filter((l) => l.org_id === profile?.org_id)
    .map((l) => ({ id: l.id as string, label: l.title as string }));
  const extraGroups = (groupRows ?? []).map((g) => g.name as string);

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/clients"
          className="text-sm font-medium text-navy-950/60 hover:text-navy-950"
        >
          ← Atgal į kontaktus
        </Link>

        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-navy-950">
          Naujas kontaktas
        </h1>
      </div>

      <ClientForm
        action={createClientRecord}
        submitLabel="Išsaugoti kontaktą"
        orgMembers={orgMembers}
        listings={listings}
        extraGroups={extraGroups}
      />
    </div>
  );
}
