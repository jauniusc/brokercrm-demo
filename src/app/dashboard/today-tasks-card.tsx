import Link from "next/link";
import { formatZonedDateTime } from "@/lib/time-zone";
import { PRIORITY_DOT_CLASSES, PRIORITY_LABELS } from "./tasks/task-constants";

export type TodayTask = {
  id: string;
  title: string;
  due: string;
  priority: string;
  overdue: boolean;
};

// Today's list shows the time alone — the day is implied. An overdue task
// can be days or weeks old, so there the date matters more than the hour.
function dueLabel(due: string, withDate: boolean) {
  return formatZonedDateTime(
    due,
    withDate
      ? { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }
      : { hour: "2-digit", minute: "2-digit" },
  );
}

// One card for both lists the dashboard opens with: what's due today, and
// what was due before today and still isn't done.
export function TasksCard({
  title,
  items,
  emptyText,
  tone = "default",
}: {
  title: string;
  items: TodayTask[];
  emptyText: string;
  tone?: "default" | "danger";
}) {
  const isDanger = tone === "danger";

  return (
    <div className="card flex min-h-0 flex-col p-4">
      <div className="flex shrink-0 items-center justify-between gap-2">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-semibold text-navy-950">
            {title}
            {items.length > 0 && (
              <span
                className={`badge ${isDanger ? "bg-red-100 text-red-700" : "bg-navy-100 text-navy-700"}`}
              >
                {items.length}
              </span>
            )}
          </p>
        </div>
        <Link
          href="/dashboard/tasks"
          className="shrink-0 text-xs font-medium text-navy-950/50 hover:text-navy-950"
        >
          Visos →
        </Link>
      </div>

      {/* Same ceiling as the activity feed: on a phone one long list must
          not bury the rest of the dashboard. */}
      <div className="mt-3 max-h-[22rem] min-h-0 flex-1 space-y-1.5 overflow-y-auto lg:max-h-none">
        {items.map((task) => (
          <Link
            key={task.id}
            href={`/dashboard/tasks/${task.id}`}
            className={`block rounded-xl border bg-white px-3 py-2.5 transition-colors hover:bg-navy-50/70 ${
              isDanger ? "border-red-200" : "border-navy-900/[0.07]"
            }`}
          >
            <div className="flex items-start gap-2">
              <span
                className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${PRIORITY_DOT_CLASSES[task.priority] ?? "bg-navy-300"}`}
                title={PRIORITY_LABELS[task.priority] ?? ""}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-sm font-medium text-navy-950">{task.title}</span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 text-[11px]">
                  <span className={isDanger ? "font-medium text-red-600" : "text-navy-950/50"}>
                    {dueLabel(task.due, isDanger)}
                  </span>
                  <span className="text-navy-950/35">{PRIORITY_LABELS[task.priority] ?? ""}</span>
                </span>
              </span>
            </div>
          </Link>
        ))}

        {items.length === 0 && (
          <div className="rounded-xl border border-dashed border-navy-900/15 px-3 py-6 text-center">
            <p className="text-xs text-navy-950/45">{emptyText}</p>
            {!isDanger && (
              <Link
                href="/dashboard/tasks"
                className="mt-1 inline-block text-xs font-medium text-navy-950/60 hover:underline"
              >
                Sukurti užduotį
              </Link>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
