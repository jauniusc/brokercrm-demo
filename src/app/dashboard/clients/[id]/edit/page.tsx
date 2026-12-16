import { getAuthUser, getCurrentProfile } from "@/lib/auth";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { updateClientRecord } from "../../actions";
import { ClientForm, type ClientClassification } from "../../client-form";
import { getOrgMembers } from "../../../get-org-members";
import { signContactPhotos } from "../../../contact-photo-urls";
import { selectAllPages } from "@/lib/supabase/batch-queries";

export const metadata = { title: "Redaguoti kontaktą" };

export default async function EditClientPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const user = await getAuthUser();

  if (!user) redirect(`/login?redirect=/dashboard/clients/${id}/edit`);

  const profile = await getCurrentProfile();

  const { data: client } = await supabase
    .from("clients")
    .select(
      "id, created_by, client_types, first_name, last_name, phone, email, address, company_name, position, birthday, comment, groups, shared_with, classification, listing_ids, photo_path",
    )
    .eq("id", id)
    .single();

  if (!client) notFound();

  if (client.created_by !== user.id) redirect(`/dashboard/clients/${id}`);

  const [orgMembers, { data: listingRows }, { data: groupRows }, photos] = await Promise.all([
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
    signContactPhotos(supabase, [client.photo_path as string | null]),
  ]);

  const listings = (listingRows ?? [])
    .filter((l) => l.org_id === profile?.org_id)
    .map((l) => ({ id: l.id as string, label: l.title as string }));
  const extraGroups = (groupRows ?? []).map((g) => g.name as string);
  const contactName =
    [client.first_name, client.last_name].filter(Boolean).join(" ") ||
    (client.company_name as string | null) ||
    "Kontaktas";

  return (
    <div className="space-y-6">
      <div>
        <Link
          href={`/dashboard/clients/${client.id}`}
          className="text-sm font-medium text-navy-950/60 hover:text-navy-950"
        >
          ← Atgal į kontaktą
        </Link>

        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-navy-950">
          Redaguoti kontaktą
        </h1>
      </div>

      <ClientForm
        action={updateClientRecord}
        submitLabel="Išsaugoti"
        hiddenFields={[{ name: "client_id", value: client.id }]}
        defaultValues={{
          ...client,
          classification: client.classification as ClientClassification,
        }}
        orgMembers={orgMembers}
        listings={listings}
        extraGroups={extraGroups}
        photo={
          profile?.org_id
            ? {
                contactId: client.id as string,
                orgId: profile.org_id as string,
                name: contactName,
                url: client.photo_path ? (photos.get(client.photo_path as string) ?? null) : null,
              }
            : undefined
        }
      />
    </div>
  );
}
