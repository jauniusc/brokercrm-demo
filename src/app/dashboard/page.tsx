import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { getAuthUser, getCurrentProfile } from "@/lib/auth";
import { getAllOrgMembers } from "./get-org-members";
import { selectAllPages, selectInChunks } from "@/lib/supabase/batch-queries";
import { TasksCard, type TodayTask } from "./today-tasks-card";
import { ActivityFeed } from "./activity-feed";
import { getActivityLog } from "./activity/get-activity-log";
import { NeedsAttentionBanner, type AttentionItem } from "./needs-attention-banner";
import { UpcomingDatesBanner, type UpcomingDateItem } from "./upcoming-dates-banner";
import { activityLevel, latestDate } from "@/lib/activity";
import {
  APP_TIME_ZONE,
  addDays,
  startOfZonedDay,
  zonedDateString,
  zonedMinutesOfDay,
} from "@/lib/time-zone";

// How far back the dashboard looks for tasks that are still open — an older
// one than this only shows on the Užduotys page.
const OVERDUE_WINDOW_DAYS = 120;
const UPCOMING_DATES_WINDOW_DAYS = 14;
const DAY_MS = 1000 * 60 * 60 * 24;

// Days from `today` to the next yearly recurrence of a date's month and
// day, and the year it falls in. Both are Lithuanian calendar dates
// (YYYY-MM-DD), so the answer doesn't depend on the server's time zone.
// A 29 February date is celebrated on the 28th in non-leap years.
function nextAnniversary(dateString: string, today: string) {
  const [, month, day] = dateString.split("-").map(Number);
  const onYear = (year: number) => {
    const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
    return `${year}-${String(month).padStart(2, "0")}-${String(Math.min(day, lastDay)).padStart(2, "0")}`;
  };

  let year = Number(today.slice(0, 4));
  let next = onYear(year);
  if (next < today) {
    year += 1;
    next = onYear(year);
  }

  const days = Math.round(
    (Date.parse(`${next}T00:00:00Z`) - Date.parse(`${today}T00:00:00Z`)) / DAY_MS,
  );

  return { days, year };
}

function clientLabel(c: { first_name: string | null; last_name: string | null; company_name: string | null }) {
  return [c.first_name, c.last_name].filter(Boolean).join(" ") || c.company_name || "Be pavadinimo";
}

// Said in Lithuanian time, whatever zone the server runs in. The name stays
// out of the greeting itself — Lithuanian would want it in the vocative.
function greeting(now: Date) {
  const hour = Math.floor(zonedMinutesOfDay(now) / 60);
  if (hour >= 5 && hour < 11) return "Labas rytas";
  if (hour >= 11 && hour < 18) return "Laba diena";
  return "Labas vakaras";
}

// "Pirmadienis, spalio 5 d." — the weekday first, as it is said aloud.
function todayLabel(now: Date) {
  const weekday = now.toLocaleDateString("lt-LT", { timeZone: APP_TIME_ZONE, weekday: "long" });
  const date = now.toLocaleDateString("lt-LT", { timeZone: APP_TIME_ZONE, month: "long", day: "numeric" });
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${date}`;
}

export const metadata = { title: "Pagrindinis" };

export default async function DashboardPage() {
  const user = await getAuthUser();

  if (!user) {
    redirect("/login?redirect=/dashboard");
  }

  const supabase = await createClient();

  const today = zonedDateString();
  const taskWindowStart = startOfZonedDay(addDays(today, -OVERDUE_WINDOW_DAYS));
  // The dashboard shows what is due today and what is already late, so the
  // query stops at the end of today — anything later belongs to Užduotys.
  const taskWindowEnd = startOfZonedDay(addDays(today, 1));

  // Everything that depends only on who's signed in goes out at once,
  // instead of one query after another.
  const [
    profile,
    { data: taskRows },
    { data: groupMemberRows },
    { data: myClients },
    { data: myListings },
    { data: myDeals },
  ] = await Promise.all([
    getCurrentProfile(),
    // Only tasks that can be this broker's: theirs, assigned to them, or
    // assigned to a group (membership is checked below). Without this an
    // owner or admin, who can see every task, got the agency's oldest 1000
    // rows — one response's cap — and today's own tasks fell off the end.
    selectAllPages((from, to) =>
      supabase
        .from("tasks")
        .select("id, title, start_time, end_time, created_by, assigned_to, assigned_group_id, status, priority")
        .gte("start_time", taskWindowStart.toISOString())
        .lt("start_time", taskWindowEnd.toISOString())
        .or(`created_by.eq.${user.id},assigned_to.cs.{${user.id}},assigned_group_id.not.is.null`)
        .order("start_time")
        .order("id")
        .range(from, to),
    ),
    supabase.from("group_members").select("group_id, user_id"),
    selectAllPages((from, to) =>
      supabase
        .from("clients")
        .select("id, first_name, last_name, company_name, updated_at, birthday")
        .eq("created_by", user.id)
        .order("id")
        .range(from, to),
    ),
    selectAllPages((from, to) =>
      supabase
        .from("listings")
        .select("id, title, updated_at, status")
        .eq("created_by", user.id)
        .eq("status", "active")
        .order("id")
        .range(from, to),
    ),
    supabase
      .from("deals")
      .select("id, client_id, deal_date")
      .eq("created_by", user.id)
      .not("client_id", "is", null),
  ]);

  const clientIds = (myClients ?? []).map((c) => c.id);
  const listingIds = (myListings ?? []).map((l) => l.id);
  const dealClientIds = Array.from(new Set((myDeals ?? []).map((d) => d.client_id).filter(Boolean)));

  const [
    allMembers,
    activity,
    { data: clientTaskRows },
    { data: listingTaskRows },
    { data: clientCommentRows },
    { data: listingCommentRows },
    { data: dealClientRows },
  ] = await Promise.all([
    profile?.org_id
      ? getAllOrgMembers(supabase, profile.org_id)
      : Promise.resolve([] as Awaited<ReturnType<typeof getAllOrgMembers>>),
    profile?.org_id
      ? getActivityLog(supabase, profile.org_id)
      : Promise.resolve([] as Awaited<ReturnType<typeof getActivityLog>>),
    selectInChunks(clientIds, (chunk) =>
      supabase.from("tasks").select("client_id, created_at").in("client_id", chunk),
    ),
    selectInChunks(listingIds, (chunk) =>
      supabase.from("tasks").select("listing_id, created_at").in("listing_id", chunk),
    ),
    selectInChunks(clientIds, (chunk) =>
      supabase.from("comments").select("entity_id, created_at").eq("entity_type", "client").in("entity_id", chunk),
    ),
    selectInChunks(listingIds, (chunk) =>
      supabase.from("comments").select("entity_id, created_at").eq("entity_type", "listing").in("entity_id", chunk),
    ),
    selectInChunks(dealClientIds as string[], (chunk) =>
      supabase.from("clients").select("id, first_name, last_name, company_name").in("id", chunk),
    ),
  ]);

  const groupMemberships: Record<string, string[]> = {};
  for (const row of groupMemberRows ?? []) {
    const groupId = row.group_id as string;
    (groupMemberships[groupId] ??= []).push(row.user_id as string);
  }

  // The left-hand column: my own open tasks due today (or already overdue),
  // most important first — overdue, then priority, then time of day.
  const nowInstant = new Date();
  const PRIORITY_ORDER: Record<string, number> = { high: 0, medium: 1, low: 2 };

  type TaskRow = NonNullable<typeof taskRows>[number];

  const isMine = (task: TaskRow) =>
    task.created_by === user.id ||
    (task.assigned_to ?? []).includes(user.id) ||
    (task.assigned_group_id != null &&
      (groupMemberships[task.assigned_group_id] ?? []).includes(user.id));

  // One pass over this broker's tasks feeds both lists: what is due today
  // and what was due earlier and still isn't done.
  const myTasks = (taskRows ?? []).filter(isMine).map((task) => {
    const due = (task.end_time ?? task.start_time) as string;
    return {
      id: task.id as string,
      title: task.title as string,
      due,
      date: zonedDateString(new Date(due)),
      priority: (task.priority as string) ?? "medium",
      open: task.status !== "done",
      dueMs: new Date(due).getTime(),
    };
  });

  const openTasks = myTasks.filter((task) => task.open);

  // Due today: the most pressing first — anything whose hour has already
  // passed, then by priority, then by time of day.
  const todayTasks: TodayTask[] = openTasks
    .filter((task) => task.date === today)
    .sort(
      (a, b) =>
        Number(b.dueMs < nowInstant.getTime()) - Number(a.dueMs < nowInstant.getTime()) ||
        (PRIORITY_ORDER[a.priority] ?? 1) - (PRIORITY_ORDER[b.priority] ?? 1) ||
        a.dueMs - b.dueMs,
    )
    .map(({ id, title, due, priority, dueMs }) => ({
      id,
      title,
      due,
      priority,
      overdue: dueMs < nowInstant.getTime(),
    }));

  // Overdue: a separate list, oldest first — those are the ones that get
  // forgotten when they sit mixed into today's work.
  const overdueTasks: TodayTask[] = openTasks
    .filter((task) => task.date < today)
    .sort((a, b) => a.dueMs - b.dueMs)
    .map(({ id, title, due, priority }) => ({ id, title, due, priority, overdue: true }));

  // "Needs attention": my own clients/listings that have gone quiet for
  // 30+ days — a task, a comment, or the record itself changing all count
  // as activity. Scoped to "my own" to keep this a short, personal list
  // rather than an org-wide audit.
  const attentionItems: AttentionItem[] = [];

  function latestByKey(rows: { created_at: string }[] | null, key: string) {
    const map: Record<string, string> = {};
    for (const row of rows ?? []) {
      const id = (row as unknown as Record<string, string>)[key];
      if (!map[id] || row.created_at > map[id]) map[id] = row.created_at;
    }
    return map;
  }

  const latestClientTask = latestByKey(clientTaskRows, "client_id");
  const latestListingTask = latestByKey(listingTaskRows, "listing_id");
  const latestClientComment = latestByKey(clientCommentRows, "entity_id");
  const latestListingComment = latestByKey(listingCommentRows, "entity_id");

  const nowMs = nowInstant.getTime();
  const daysSince = (date: Date | null) =>
    date ? Math.floor((nowMs - date.getTime()) / DAY_MS) : 99;

  for (const c of myClients ?? []) {
    const last = latestDate(c.updated_at, latestClientTask[c.id], latestClientComment[c.id]);
    if (activityLevel(last) !== "frozen") continue;
    attentionItems.push({ id: c.id, kind: "client", label: clientLabel(c), days: daysSince(last) });
  }

  for (const l of myListings ?? []) {
    const last = latestDate(l.updated_at, latestListingTask[l.id], latestListingComment[l.id]);
    if (activityLevel(last) !== "frozen") continue;
    attentionItems.push({ id: l.id, kind: "listing", label: l.title, days: daysSince(last) });
  }

  attentionItems.sort((a, b) => b.days - a.days);

  // "Upcoming dates": client birthdays and yearly deal anniversaries within
  // the next 2 weeks, scoped to "my own" for the same reason as attention
  // items above. Anniversary year 0 (the deal itself) doesn't count.
  const upcomingDateItems: UpcomingDateItem[] = [];

  for (const c of myClients ?? []) {
    if (!c.birthday) continue;
    const { days } = nextAnniversary(c.birthday as string, today);
    if (days > UPCOMING_DATES_WINDOW_DAYS) continue;
    upcomingDateItems.push({ id: c.id, kind: "birthday", label: clientLabel(c), days });
  }

  const dealClientNameById = Object.fromEntries(
    (dealClientRows ?? []).map((c) => [c.id, clientLabel(c)]),
  );

  for (const d of myDeals ?? []) {
    const dealDate = d.deal_date as string;
    const { days, year } = nextAnniversary(dealDate, today);
    if (days > UPCOMING_DATES_WINDOW_DAYS) continue;
    const years = year - Number(dealDate.slice(0, 4));
    if (years < 1) continue;
    upcomingDateItems.push({
      id: d.id,
      kind: "anniversary",
      label: `${dealClientNameById[d.client_id as string] ?? "Klientas"} (${years} m.)`,
      days,
    });
  }

  upcomingDateItems.sort((a, b) => a.days - b.days);

  return (
    // On a phone the page is an ordinary scrolling column: each card is as
    // tall as it needs to be, so nothing ends up squeezed into a sliver with
    // a scrollbar of its own. From lg up it goes back to filling the screen.
    <div className="flex flex-col gap-4 lg:h-full">
      <div className="min-w-0 shrink-0">
        <h1 className="text-2xl font-extrabold tracking-tight text-navy-950 sm:text-3xl">
          {greeting(nowInstant)}
        </h1>
        <p className="mt-1 truncate text-sm text-navy-950/60 sm:text-base">
          {todayLabel(nowInstant)}
          {" · "}
          {profile?.full_name?.trim() || user.email}
        </p>
      </div>

      <div className="shrink-0 space-y-2">
        <NeedsAttentionBanner items={attentionItems.slice(0, 10)} />
        <UpcomingDatesBanner items={upcomingDateItems.slice(0, 10)} />
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:min-h-0 lg:flex-1">
        <TasksCard
          title="Šiandienos užduotys"
          items={todayTasks.slice(0, 20)}
          emptyText="Šiandienai užduočių nėra."
        />
        <TasksCard
          title="Vėluojančios užduotys"
          tone="danger"
          items={overdueTasks.slice(0, 20)}
          emptyText="Vėluojančių užduočių nėra."
        />
      </div>

      <div className="flex flex-col lg:min-h-0 lg:flex-[1.3]">
        <ActivityFeed items={activity} members={allMembers} now={nowInstant.toISOString()} />
      </div>
    </div>
  );
}
