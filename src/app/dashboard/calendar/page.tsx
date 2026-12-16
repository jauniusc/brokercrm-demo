import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getAuthUser, getCurrentProfile } from "@/lib/auth";
import { getOrgMembers } from "../get-org-members";
import { selectAllPages } from "@/lib/supabase/batch-queries";
import { getTaskPickerOptions } from "../tasks/get-picker-options";
import { LocalCalendar, type LocalTask } from "./local-calendar";
import { addDays, startOfZonedDay, zonedDateString } from "@/lib/time-zone";

// Fetched once, up front, so the calendar can navigate weeks and months on
// the client without a round-trip for every page flip.
const DAYS_BACK = 45;
const DAYS_FORWARD = 90;

export const metadata = { title: "Kalendorius" };

export default async function CalendarPage() {
  const user = await getAuthUser();

  if (!user) redirect("/login?redirect=/dashboard/calendar");

  const supabase = await createClient();

  const today = zonedDateString();
  const rangeStart = startOfZonedDay(addDays(today, -DAYS_BACK));
  const rangeEnd = startOfZonedDay(addDays(today, DAYS_FORWARD));

  const profile = await getCurrentProfile();

  if (!profile?.org_id) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-navy-950">Kalendorius</h1>
        <p className="mt-2 text-sm text-navy-950/60">
          Turi priklausyti organizacijai, kad galėtum matyti kalendorių.
        </p>
      </div>
    );
  }

  const [
    { data: taskRows },
    { data: groupRows },
    { data: groupMemberRows },
    { clients, partners, listings },
    orgMembers,
  ] = await Promise.all([
    selectAllPages<LocalTask>((from, to) =>
      supabase
        .from("tasks")
        .select(
          "id, title, start_time, end_time, created_by, assigned_to, assigned_group_id, task_type, status, location, reminder_minutes, client_id, partner_id, listing_id",
        )
        .gte("start_time", rangeStart.toISOString())
        .lt("start_time", rangeEnd.toISOString())
        .order("start_time")
        .order("id")
        .range(from, to),
    ),
    supabase.from("groups").select("id, name").order("created_at"),
    supabase.from("group_members").select("group_id, user_id"),
    getTaskPickerOptions(supabase, profile.org_id),
    getOrgMembers(supabase, profile.org_id, user.id),
  ]);

  const groupMemberships: Record<string, string[]> = {};
  for (const row of groupMemberRows ?? []) {
    const groupId = row.group_id as string;
    (groupMemberships[groupId] ??= []).push(row.user_id as string);
  }

  const groups = (groupRows ?? []).map((g) => ({
    id: g.id as string,
    name: g.name as string,
    memberIds: groupMemberships[g.id as string] ?? [],
  }));

  const tasks: LocalTask[] = taskRows;

  // Chrome-less on purpose: the calendar is its own app surface, so it fills
  // the page the way Notion Calendar fills its window. On a phone it keeps a
  // workable floor and the page scrolls to it.
  return (
    <div className="h-full min-h-[30rem]">
      <LocalCalendar
        tasks={tasks}
        orgMembers={orgMembers}
        groups={groups}
        clients={clients}
        listings={listings}
        partners={partners}
        currentUserId={user.id}
        currentUserRole={(profile.role as string | null) ?? "agent"}
        groupMemberships={groupMemberships}
        today={today}
      />
    </div>
  );
}
