import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getAuthUser, getCurrentProfile } from "@/lib/auth";
import { getAllOrgMembers } from "../get-org-members";
import { selectAllPages, selectInChunks } from "@/lib/supabase/batch-queries";
import { signContactPhotos } from "../contact-photo-urls";
import { memberLabel } from "../member-label";
import { formatZonedDate } from "@/lib/time-zone";
import { latestDate } from "@/lib/activity";
import { CLIENT_GROUPS, CLIENT_TYPES } from "./client-constants";
import { ContactsList, type ContactListingOption, type ContactRow } from "./contacts-list";

const DAY_MS = 1000 * 60 * 60 * 24;

function lastActivityLabel(date: Date | null, nowMs: number) {
  if (!date) return "—";
  const days = Math.floor((nowMs - date.getTime()) / DAY_MS);
  if (days <= 0) return "šiandien";
  if (days === 1) return "vakar";
  if (days < 30) return `prieš ${days} d.`;
  const months = Math.floor(days / 30);
  return months < 12 ? `prieš ${months} mėn.` : `prieš ${Math.floor(months / 12)} m.`;
}

export const metadata = { title: "Kontaktai" };

export default async function ContactsPage() {
  const supabase = await createClient();

  const user = await getAuthUser();

  if (!user) redirect("/login?redirect=/dashboard/clients");

  const profile = await getCurrentProfile();

  if (!profile?.org_id) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-navy-950">Kontaktai</h1>
        <p className="mt-2 text-sm text-navy-950/60">
          Turi priklausyti organizacijai, kad galėtum matyti ir kurti kontaktus.
        </p>
      </div>
    );
  }

  // The owner sees every contact in the agency (enforced in the database);
  // everyone else sees their own plus the ones shared with them.
  const isOwner = profile.role === "owner";

  const { data: clients } = await selectAllPages((from, to) =>
    supabase
      .from("clients")
      .select(
        "id, first_name, last_name, company_name, phone, email, address, comment, client_types, groups, shared_with, created_by, listing_ids, photo_path, updated_at",
      )
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to),
  );

  const clientIds = clients.map((c) => c.id as string);

  const [
    { data: taskRows },
    { data: commentRows },
    { data: requirementRows },
    { data: listingRows },
    { data: customGroupRows },
    members,
  ] = await Promise.all([
    selectInChunks(clientIds, (chunk) =>
      supabase.from("tasks").select("client_id, created_at, status, start_time").in("client_id", chunk),
    ),
    selectInChunks(clientIds, (chunk) =>
      supabase
        .from("comments")
        .select("entity_id, created_at")
        .eq("entity_type", "client")
        .in("entity_id", chunk),
    ),
    selectInChunks(clientIds, (chunk) =>
      supabase.from("buyer_requirements").select("client_id").in("client_id", chunk),
    ),
    selectAllPages((from, to) =>
      supabase
        .from("listings")
        .select("id, org_id, title")
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
    supabase.from("contact_groups").select("name").order("name"),
    getAllOrgMembers(supabase, profile.org_id),
  ]);

  const latestTaskByClient: Record<string, string> = {};
  const openTasksByClient: Record<string, number> = {};
  const totalTasksByClient: Record<string, number> = {};
  const nextTaskByClient: Record<string, string> = {};
  for (const row of taskRows ?? []) {
    const id = row.client_id as string;
    totalTasksByClient[id] = (totalTasksByClient[id] ?? 0) + 1;
    if (!latestTaskByClient[id] || row.created_at > latestTaskByClient[id]) {
      latestTaskByClient[id] = row.created_at;
    }
    if (row.status !== "done") {
      openTasksByClient[id] = (openTasksByClient[id] ?? 0) + 1;
      if (!nextTaskByClient[id] || row.start_time < nextTaskByClient[id]) {
        nextTaskByClient[id] = row.start_time;
      }
    }
  }

  const latestCommentByClient: Record<string, string> = {};
  for (const row of commentRows ?? []) {
    const id = row.entity_id as string;
    if (!latestCommentByClient[id] || row.created_at > latestCommentByClient[id]) {
      latestCommentByClient[id] = row.created_at;
    }
  }

  const withRequirement = new Set((requirementRows ?? []).map((r) => r.client_id as string));
  const memberById = Object.fromEntries(members.map((m) => [m.id, m]));
  const nowMs = new Date().getTime();

  const contactPhotos = await signContactPhotos(
    supabase,
    clients.map((c) => c.photo_path as string | null),
  );

  const rows: ContactRow[] = clients.map((client) => {
    const id = client.id as string;
    const personName = [client.first_name, client.last_name].filter(Boolean).join(" ");
    const lastActivity = latestDate(
      client.updated_at,
      latestTaskByClient[id],
      latestCommentByClient[id],
    );
    const broker =
      isOwner && client.created_by !== user.id && client.created_by
        ? (memberById[client.created_by as string] ?? null)
        : null;

    return {
      id,
      name: personName || (client.company_name as string | null) || null,
      // A person's company is worth showing under their name.
      company: personName ? ((client.company_name as string | null) ?? null) : null,
      photoUrl: client.photo_path ? (contactPhotos.get(client.photo_path as string) ?? null) : null,
      types: (client.client_types as string[] | null) ?? [],
      groups: (client.groups as string[] | null) ?? [],
      phone: (client.phone as string | null) ?? null,
      email: (client.email as string | null) ?? null,
      address: (client.address as string | null) ?? null,
      comment: (client.comment as string | null) ?? null,
      listingIds: (client.listing_ids as string[] | null) ?? [],
      openTasks: openTasksByClient[id] ?? 0,
      totalTasks: totalTasksByClient[id] ?? 0,
      nextTaskAt: nextTaskByClient[id] ?? null,
      hasRequirement: withRequirement.has(id),
      lastActivityLabel: lastActivityLabel(lastActivity, nowMs),
      lastActivityTitle: lastActivity ? formatZonedDate(lastActivity) : null,
      isShared:
        client.created_by !== user.id &&
        Boolean((client.shared_with as string[] | null)?.includes(user.id)),
      brokerName: broker ? memberLabel(broker.full_name, broker.email) : null,
      canEdit: client.created_by === user.id,
    };
  });

  const listings: ContactListingOption[] = (listingRows ?? [])
    .filter((l) => l.org_id === profile.org_id)
    .map((l) => ({ id: l.id as string, label: l.title as string }));

  // Built-in groups plus whatever the agency made for itself, and anything
  // already written on a contact (so an old group never disappears).
  const groupOptions = Array.from(
    new Set([
      ...CLIENT_GROUPS,
      ...((customGroupRows ?? []).map((g) => g.name as string)),
      ...rows.flatMap((r) => r.groups),
    ]),
  ).sort((a, b) => a.localeCompare(b, "lt"));

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-xl font-extrabold tracking-tight text-navy-950">Kontaktai</h1>
        <p className="text-xs text-navy-950/50">
          {isOwner ? "Visi agentūros kontaktai" : "Tavo kontaktai ir tau pasidalinti"} · {rows.length}
        </p>
      </div>

      <ContactsList
        rows={rows}
        listings={listings}
        groupOptions={groupOptions}
        clientTypes={[...CLIENT_TYPES]}
        isOwner={isOwner}
      />
    </div>
  );
}
