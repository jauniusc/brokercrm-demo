import { getAuthUser, getCurrentProfile } from "@/lib/auth";
import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getAllOrgMembers } from "../../get-org-members";
import { getTaskPickerOptions } from "../get-picker-options";
import { MemberChip } from "../../avatar";
import { TaskAttachments } from "../task-attachments";
import { getTaskAttachments } from "../get-task-attachments";
import { TaskForm } from "../task-modal";
import { formatZonedDateTime } from "@/lib/time-zone";
import {
  STATUS_LABELS,
  PRIORITY_LABELS,
  STATUS_BADGE_CLASSES,
  PRIORITY_BADGE_CLASSES,
  REMINDER_LABELS,
  TASK_TYPE_LABELS,
} from "../task-constants";
import type { Task, LinkOption, Group } from "../task-constants";

const TASK_COLUMNS =
  "id, title, description, start_time, end_time, created_at, created_by, assigned_to, assigned_group_id, shared_with, status, priority, term, location, reminder_minutes, client_id, listing_id, partner_id, task_type";

// Rendered on the server, so the zone is explicit — otherwise times show in
// the host's zone (UTC on Vercel), three hours off from Lithuanian time.
function formatDate(iso: string) {
  return formatZonedDateTime(iso, {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// The task's title in the browser tab, to tell several open tasks apart.
export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase.from("tasks").select("title").eq("id", id).maybeSingle();
  return { title: data?.title || "Užduotis" };
}

export default async function TaskDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;

  const user = await getAuthUser();

  if (!user) redirect(`/login?redirect=/dashboard/tasks/${id}`);

  const supabase = await createClient();

  const [profile, { data: task }] = await Promise.all([
    getCurrentProfile(),
    supabase.from("tasks").select(TASK_COLUMNS).eq("id", id).maybeSingle(),
  ]);

  if (!profile?.org_id) notFound();
  if (!task) notFound();

  const orgId = profile.org_id as string;
  const none = Promise.resolve({ data: null });

  // Everything else depends only on the task itself, so it all goes out at
  // once instead of a dozen queries one after another.
  const [
    { data: creatorProfile },
    { data: groupRow },
    { data: clientRow },
    { data: listingRow },
    allMembers,
    { data: groupRows },
    { data: groupMemberRows },
    { clients, partners, listings },
    { data: templateRows },
    documents,
  ] = await Promise.all([
    // A task keeps existing after its creator's account is deleted.
    task.created_by
      ? supabase.from("profiles").select("id, email, full_name, avatar_url").eq("id", task.created_by).maybeSingle()
      : none,
    task.assigned_group_id
      ? supabase.from("groups").select("id, name").eq("id", task.assigned_group_id).maybeSingle()
      : none,
    task.client_id
      ? supabase.from("clients").select("id, first_name, last_name, company_name").eq("id", task.client_id).maybeSingle()
      : none,
    task.listing_id
      ? supabase.from("listings").select("id, title").eq("id", task.listing_id).maybeSingle()
      : none,
    getAllOrgMembers(supabase, orgId),
    supabase.from("groups").select("id, name").order("created_at"),
    supabase.from("group_members").select("group_id, user_id"),
    getTaskPickerOptions(supabase, orgId),
    supabase.from("request_templates").select("id, title").order("title"),
    getTaskAttachments(supabase, orgId, id),
  ]);

  const orgMembers = allMembers.filter((m) => m.id !== user.id);
  const memberById = Object.fromEntries(allMembers.map((m) => [m.id, m]));

  const groups: Group[] = (groupRows ?? []).map((g) => ({
    id: g.id as string,
    name: g.name as string,
    memberIds: (groupMemberRows ?? [])
      .filter((m) => m.group_id === g.id)
      .map((m) => m.user_id as string),
  }));

  const templates: LinkOption[] = (templateRows ?? []).map((t) => ({
    id: t.id as string,
    label: t.title as string,
  }));

  const partnerLabel = task.partner_id
    ? (partners.find((p) => p.id === task.partner_id)?.label ?? "Specialistas")
    : null;

  const role = (profile.role as string | null) ?? "agent";
  const canAssignOthers = role === "owner" || role === "admin";
  // Matches the "Creators, owners and admins update tasks" RLS policy —
  // anyone else can view this page (assignee, group member, shared-with)
  // but saving an edit would be rejected, so don't offer the button at all.
  const canEditTask = task.created_by === user.id || canAssignOthers;

  const creator = creatorProfile
    ? { email: creatorProfile.email, fullName: creatorProfile.full_name, avatarUrl: creatorProfile.avatar_url }
    : null;

  const clientLabel = clientRow
    ? [clientRow.first_name, clientRow.last_name].filter(Boolean).join(" ") ||
      clientRow.company_name ||
      "Be pavadinimo"
    : null;

  const reminderLabel =
    task.reminder_minutes === null ? null : (REMINDER_LABELS[String(task.reminder_minutes)] ?? `Prieš ${task.reminder_minutes} min.`);

  return (
    <div className="space-y-6">
      <Link
        href="/dashboard/tasks"
        className="text-sm font-medium text-navy-950/60 hover:text-navy-950"
      >
        ← Atgal į užduotis
      </Link>

      {canEditTask ? (
        <div className="space-y-2">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 px-1 text-xs text-navy-950/50">
            <span className="flex items-center gap-1.5">
              Įkėlė:
              {creator && task.created_by ? (
                <MemberChip
                  id={task.created_by}
                  email={creator.email}
                  fullName={creator.fullName}
                  avatarUrl={creator.avatarUrl}
                  size={18}
                  className="font-medium text-navy-950/70"
                />
              ) : (
                <span className="font-medium text-navy-950/50">Buvęs narys</span>
              )}
            </span>
            <span>Sukurta: {formatDate(task.created_at)}</span>
          </div>
          <TaskForm
            variant="page"
            task={task as Task}
            orgId={profile.org_id}
            orgMembers={orgMembers}
            groups={groups}
            clients={clients}
            listings={listings}
            partners={partners}
            templates={templates}
            currentUserId={user.id}
            canAssignOthers={canAssignOthers}
          />
        </div>
      ) : (
        <div className="card space-y-4 p-6">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <h1 className="text-xl font-bold text-navy-950">{task.title}</h1>
            <div className="flex flex-wrap gap-1.5">
              {task.task_type && (
                <span className="badge bg-navy-50 text-navy-700">{TASK_TYPE_LABELS[task.task_type]}</span>
              )}
              <span className={`badge ${PRIORITY_BADGE_CLASSES[task.priority]}`}>
                {PRIORITY_LABELS[task.priority]}
              </span>
              <span className={`badge ${STATUS_BADGE_CLASSES[task.status]}`}>{STATUS_LABELS[task.status]}</span>
            </div>
          </div>

          {task.description && (
            <p className="text-sm whitespace-pre-wrap text-navy-950/70">{task.description}</p>
          )}

          <div className="grid grid-cols-1 gap-4 border-t border-navy-900/[0.06] pt-4 sm:grid-cols-2">
            <div>
              <p className="text-xs text-navy-950/40">Priskirta</p>
              {task.assigned_group_id ? (
                <p className="font-medium text-navy-950">👥 {groupRow?.name ?? "?"}</p>
              ) : (
                <div className="mt-1 flex flex-wrap gap-2">
                  {(task.assigned_to ?? []).map((uid: string) => {
                    const m = memberById[uid];
                    return m ? (
                      <MemberChip
                        key={uid}
                        id={uid}
                        email={m.email}
                        fullName={m.full_name}
                        avatarUrl={m.avatar_url}
                        size={20}
                        className="text-sm text-navy-950"
                      />
                    ) : (
                      <span key={uid} className="text-sm text-navy-950">
                        —
                      </span>
                    );
                  })}
                  {(task.assigned_to ?? []).length === 0 && <p className="text-navy-950">—</p>}
                </div>
              )}
            </div>

            <div>
              <p className="text-xs text-navy-950/40">Įkėlė</p>
              {creator && task.created_by ? (
                <MemberChip
                  id={task.created_by}
                  email={creator.email}
                  fullName={creator.fullName}
                  avatarUrl={creator.avatarUrl}
                  size={20}
                  className="font-medium text-navy-950"
                />
              ) : (
                <p className="font-medium text-navy-950/50">Buvęs narys</p>
              )}
            </div>

            <div>
              <p className="text-xs text-navy-950/40">Kada</p>
              <p className="font-medium text-navy-950">
                {formatDate(task.start_time)}
                {task.end_time ? ` – ${formatDate(task.end_time)}` : ""}
              </p>
            </div>

            {reminderLabel && (
              <div>
                <p className="text-xs text-navy-950/40">Priminimas</p>
                <p className="font-medium text-navy-950">🔔 {reminderLabel}</p>
              </div>
            )}

            {task.location && (
              <div>
                <p className="text-xs text-navy-950/40">Vieta</p>
                <p className="font-medium text-navy-950">📍 {task.location}</p>
              </div>
            )}

            {clientLabel && (
              <div>
                <p className="text-xs text-navy-950/40">Susijęs klientas</p>
                <Link href={`/dashboard/clients/${task.client_id}`} className="font-medium text-navy-950 hover:underline">
                  {clientLabel}
                </Link>
              </div>
            )}

            {partnerLabel && (
              <div>
                <p className="text-xs text-navy-950/40">Specialistas</p>
                <p className="font-medium text-navy-950">🛠️ {partnerLabel}</p>
              </div>
            )}

            {listingRow && (
              <div>
                <p className="text-xs text-navy-950/40">Susijęs NT objektas</p>
                <Link href={`/dashboard/listings/${task.listing_id}`} className="font-medium text-navy-950 hover:underline">
                  {listingRow.title}
                </Link>
              </div>
            )}

            {(task.shared_with?.length ?? 0) > 0 && (
              <div className="sm:col-span-2">
                <p className="text-xs text-navy-950/40">Pasidalinta su</p>
                <div className="mt-1 flex flex-wrap gap-2">
                  {(task.shared_with ?? []).map((uid: string) => {
                    const m = memberById[uid];
                    return m ? (
                      <MemberChip
                        key={uid}
                        id={uid}
                        email={m.email}
                        fullName={m.full_name}
                        avatarUrl={m.avatar_url}
                        size={20}
                        className="text-sm text-navy-950"
                      />
                    ) : (
                      <span key={uid} className="text-sm text-navy-950">
                        —
                      </span>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      <div className="card p-6">
        <TaskAttachments orgId={profile.org_id} taskId={id} attachments={documents} />
      </div>
    </div>
  );
}
