import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getAuthUser, getCurrentProfile } from "@/lib/auth";
import { getAllOrgMembers } from "../get-org-members";
import { selectAllPages } from "@/lib/supabase/batch-queries";
import { getTaskPickerOptions } from "./get-picker-options";
import { TaskManager } from "./task-manager";
import type { Task, LinkOption, Group } from "./task-constants";

export const metadata = { title: "Užduotys" };

const TASK_COLUMNS =
  "id, title, description, start_time, end_time, created_at, created_by, assigned_to, assigned_group_id, shared_with, status, priority, term, location, reminder_minutes, client_id, listing_id, partner_id, task_type, completed_at";

export default async function TasksPage() {
  const user = await getAuthUser();

  if (!user) redirect("/login?redirect=/dashboard/tasks");

  const supabase = await createClient();

  // The profile is normally already loaded by the layout (cached per
  // request), so waiting for it first costs nothing; everything after it
  // goes out at once.
  const profile = await getCurrentProfile();

  if (!profile?.org_id) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-navy-950">Užduotys</h1>
        <p className="mt-2 text-sm text-navy-950/60">
          Turi priklausyti organizacijai, kad galėtum matyti užduotis.
        </p>
      </div>
    );
  }

  const orgId = profile.org_id;
  const [
    { data: taskRows, error: tasksError },
    { data: groupRows },
    { data: groupMemberRows },
    { data: templateRows },
    { clients, partners, listings },
    allMembers,
  ] = await Promise.all([
    // Every task, page by page: one response stops at 1000 rows, and with
    // the oldest first that silently cut off the newest tasks.
    selectAllPages<Task>((from, to) =>
      supabase
        .from("tasks")
        .select(TASK_COLUMNS)
        .order("start_time")
        .order("id")
        .range(from, to),
    ),
    supabase.from("groups").select("id, name").order("created_at"),
    supabase.from("group_members").select("group_id, user_id"),
    supabase.from("request_templates").select("id, title").order("title"),
    getTaskPickerOptions(supabase, orgId),
    getAllOrgMembers(supabase, orgId),
  ]);

  if (tasksError && taskRows.length === 0) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-navy-950">Užduotys</h1>
        <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          Nepavyko įkelti užduočių. Perkrauk puslapį po kelių sekundžių.
        </p>
      </div>
    );
  }

  const tasks: Task[] = taskRows;

  const membersByGroup: Record<string, string[]> = {};
  for (const m of groupMemberRows ?? []) {
    (membersByGroup[m.group_id as string] ??= []).push(m.user_id as string);
  }

  const groups: Group[] = (groupRows ?? []).map((g) => ({
    id: g.id as string,
    name: g.name as string,
    memberIds: membersByGroup[g.id as string] ?? [],
  }));

  const templates: LinkOption[] = (templateRows ?? []).map((t) => ({
    id: t.id as string,
    label: t.title as string,
  }));

  const orgMembers = allMembers.filter((m) => m.id !== user.id);

  return (
    <div className="flex flex-col gap-3 sm:h-full">
      <h1 className="shrink-0 text-xl font-extrabold tracking-tight text-navy-950">Užduotys</h1>

      <div className="sm:min-h-0 sm:flex-1">
        <TaskManager
          tasks={tasks}
          orgId={orgId}
          orgMembers={orgMembers}
          allMembers={allMembers}
          groups={groups}
          clients={clients}
          listings={listings}
          partners={partners}
          templates={templates}
          currentUserId={user.id}
          currentUserRole={(profile.role as string | null) ?? "agent"}
        />
      </div>
    </div>
  );
}
