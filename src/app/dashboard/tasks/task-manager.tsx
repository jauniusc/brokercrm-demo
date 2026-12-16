"use client";

import { Select } from "@/app/dashboard/select";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import { createTask, deleteTask, updateTask, updateTaskStatus } from "./actions";
import { showToast } from "../toast";
import { TaskModal, type TaskPrefill } from "./task-modal";
import { AiTaskBar } from "./ai-task-bar";
import { TaskRowMenu } from "./task-row-menu";
import { TaskBoard, type BoardColumn } from "./task-board";
import { eventColor } from "../calendar/calendar-theme";
import { FieldPopover } from "./field-popover";
import { ListingEditor, ContactEditor, TermEditor, PriorityEditor, AssigneeEditor } from "./task-field-editors";
import { ContactInitials } from "./task-fields";
import { Avatar } from "../avatar";
import { firstName, memberLabel } from "../member-label";
import {
  TASK_STATUSES,
  TASK_PRIORITIES,
  TASK_TYPES,
  STATUS_LABELS,
  PRIORITY_LABELS,
  PRIORITY_COLORS,
  PRIORITY_BADGE_CLASSES,
  PRIORITY_DOT_CLASSES,
  STATUS_BADGE_CLASSES,
  TASK_TYPE_LABELS,
  TASK_TYPE_BADGE_CLASSES,
} from "./task-constants";
import type { Task, ContactOption, LinkOption, ListingOption, Group } from "./task-constants";
import type { OrgMember } from "../get-org-members";
import {
  APP_TIME_ZONE,
  addDays,
  atZonedDay,
  nextZonedHour,
  startOfZonedDay,
  zonedDateString,
  zonedDateTimeLocalValue as toDatetimeLocalValue,
} from "@/lib/time-zone";
import { useEscapeKey } from "../use-escape-key";

const LIST_PAGE_SIZE = 150;

// A finished task leaves "Visos" for the archive this long after it was done.
const ARCHIVE_AFTER_MS = 2 * 24 * 60 * 60 * 1000;

function formatDate(iso: string) {
  return new Date(iso).toLocaleString("lt-LT", {
    timeZone: APP_TIME_ZONE,
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function formatShortDate(iso: string) {
  return new Date(iso).toLocaleString("lt-LT", {
    timeZone: APP_TIME_ZONE,
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// How long the "Atšaukti" button stays after deleting a task.
const UNDO_DELETE_MS = 5000;

const POSTPONE_OPTIONS = [
  { days: 1, label: "Į rytojų" },
  { days: 3, label: "Po 3 dienų" },
  { days: 7, label: "Po savaitės" },
];

function timeRemaining(deadlineIso: string, status: string, completedAt: string | null) {
  if (status === "done") {
    const when = completedAt
      ? ` ${new Date(completedAt).toLocaleDateString("lt-LT", { timeZone: APP_TIME_ZONE, month: "short", day: "numeric" })}`
      : "";
    return { label: `Atlikta${when}`, className: "text-navy-950/40" };
  }

  const diffMs = new Date(deadlineIso).getTime() - Date.now();
  const diffHours = diffMs / (1000 * 60 * 60);
  const diffDays = Math.round(diffHours / 24);

  if (diffMs < 0) {
    const overdueDays = Math.abs(diffDays);
    return {
      label: overdueDays === 0 ? "Vėluoja" : `Vėluoja ${overdueDays} d.`,
      className: "font-medium text-red-600",
    };
  }
  if (diffHours < 24) {
    return { label: `Liko ${Math.max(Math.round(diffHours), 0)} val.`, className: "font-medium text-amber-600" };
  }
  return { label: `Liko ${diffDays} d.`, className: "text-navy-950/60" };
}

function PriorityFlag({ priority }: { priority: string }) {
  const color = PRIORITY_COLORS[priority];
  return (
    <span className="flex items-center gap-1.5" title={PRIORITY_LABELS[priority]}>
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ backgroundColor: color?.dot }} />
      <span className="text-[11px] text-navy-950/60">{PRIORITY_LABELS[priority]}</span>
    </span>
  );
}

export function TaskManager({
  tasks,
  orgId,
  orgMembers,
  allMembers,
  groups,
  clients,
  listings,
  partners,
  templates,
  currentUserId,
  currentUserRole,
}: {
  tasks: Task[];
  orgId: string;
  orgMembers: OrgMember[];
  allMembers: OrgMember[];
  groups: Group[];
  clients: ContactOption[];
  listings: ListingOption[];
  partners: ContactOption[];
  templates: LinkOption[];
  currentUserId: string;
  currentUserRole: string;
}) {
  const router = useRouter();
  const canAssignOthers = currentUserRole === "owner" || currentUserRole === "admin";

  const [view, setView] = useState<"list" | "board">("list");
  // What the board's columns are: when it's due, what kind of work, or how urgent.
  const [boardGroup, setBoardGroup] = useState<"term" | "type" | "priority">("term");
  const [quickFilter, setQuickFilter] = useState<"all" | "today" | "planned" | "overdue" | "done" | "archive">("all");
  const [statusFilter, setStatusFilter] = useState("");
  const [priorityFilter, setPriorityFilter] = useState("");
  const [deadlineFrom, setDeadlineFrom] = useState("");
  const [deadlineTo, setDeadlineTo] = useState("");
  const [assigneeFilter, setAssigneeFilter] = useState("");
  const [groupFilter, setGroupFilter] = useState("");
  const [sortBy, setSortBy] = useState<"deadline" | "priority">("deadline");
  const [search, setSearch] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);
  // The list grows on request: thousands of rows rendered at once (twice —
  // cards for phones, a table for desktops) made typing in search lag.
  const [visibleCount, setVisibleCount] = useState(LIST_PAGE_SIZE);
  const [modal, setModal] = useState<{ task: Task | null; prefill?: TaskPrefill | null } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState<Task | null>(null);
  useEscapeKey(() => setConfirmDelete(null), confirmDelete !== null);
  const [quickTitle, setQuickTitle] = useState("");
  const [quickType, setQuickType] = useState("");
  const [quickCreating, setQuickCreating] = useState(false);
  // Mirrors `tasks`, but a status change or quick-peek edit commits
  // immediately (before the server round-trip resolves) so the UI doesn't
  // snap back to the old value and then jump once the refresh lands.
  const [localTasks, setLocalTasks] = useState(tasks);
  const [syncedTasks, setSyncedTasks] = useState(tasks);
  // Tasks removed from the list but still inside their "Atšaukti" window —
  // fresh server data mustn't bring them back before they're really deleted.
  const [pendingDeleteIds, setPendingDeleteIds] = useState<Set<string>>(() => new Set());
  if (tasks !== syncedTasks) {
    setSyncedTasks(tasks);
    setLocalTasks(pendingDeleteIds.size > 0 ? tasks.filter((t) => !pendingDeleteIds.has(t.id)) : tasks);
  }

  const profileById = Object.fromEntries(allMembers.map((m) => [m.id, m]));
  const groupById = Object.fromEntries(groups.map((g) => [g.id, g.name]));
  const clientById = Object.fromEntries(clients.map((c) => [c.id, c]));
  const listingById = Object.fromEntries(listings.map((l) => [l.id, l]));
  const partnerById = Object.fromEntries(partners.map((p) => [p.id, p]));

  // userId is null for a task whose creator's account has been deleted.
  function creatorInfo(userId: string | null) {
    const profile = userId ? profileById[userId] : undefined;
    return {
      email: profile?.email ?? "—",
      fullName: profile?.full_name ?? null,
      avatarUrl: profile?.avatar_url ?? null,
    };
  }

  function assigneeDisplay(task: Task, size = 18) {
    if (task.assigned_group_id) {
      return (
        <span className="flex items-center gap-1">
          <span
            className="flex shrink-0 items-center justify-center rounded-full bg-navy-100 text-xs"
            style={{ width: size, height: size }}
          >
            👥
          </span>
          {groupById[task.assigned_group_id] ?? "?"}
        </span>
      );
    }

    if (task.assigned_to && task.assigned_to.length > 0) {
      return (
        <div className="flex flex-wrap items-center gap-1.5">
          {task.assigned_to.map((id) => {
            const info = creatorInfo(id);
            return (
              <span key={id} className="flex items-center gap-1">
                <Avatar id={id} email={info.email} fullName={info.fullName} avatarUrl={info.avatarUrl} size={size} />
                {firstName(info.fullName, info.email)}
              </span>
            );
          })}
        </div>
      );
    }

    return "—";
  }

  // Priskirta column: avatars with names, kept to two lines at most.
  function renderAssigneeList(task: Task, editable: boolean) {
    if (task.assigned_group_id) {
      return (
        <span className="flex items-center gap-1.5 text-xs font-medium text-navy-950/80">
          <span className="flex h-5 w-5 items-center justify-center rounded-full bg-navy-100 text-[10px]">👥</span>
          <span className="truncate">{groupById[task.assigned_group_id] ?? "Grupė"}</span>
        </span>
      );
    }

    const ids = task.assigned_to ?? [];
    if (ids.length === 0) {
      return editable ? (
        <span className="text-xs text-navy-950/40 opacity-0 group-hover:opacity-100">+ Priskirti</span>
      ) : (
        <span className="text-xs text-navy-950/30">—</span>
      );
    }

    const shown = ids.slice(0, 2);
    const extra = ids.length - shown.length;
    return (
      <span className="flex flex-col gap-0.5">
        {shown.map((id) => {
          const info = creatorInfo(id);
          return (
            <span key={id} className="flex items-center gap-1.5">
              <Avatar id={id} email={info.email} fullName={info.fullName} avatarUrl={info.avatarUrl} size={18} />
              <span className="max-w-[92px] truncate text-[11px] font-medium text-navy-950/80">
                {id === currentUserId ? "Aš" : memberLabel(info.fullName, info.email)}
              </span>
            </span>
          );
        })}
        {extra > 0 && <span className="pl-6 text-[10px] text-navy-950/45">+{extra}</span>}
      </span>
    );
  }

  function classifyTask(t: Task): "today" | "planned" | "overdue" | "done" | "archive" {
    const now = new Date();
    if (t.status === "done") {
      const completedAt = t.completed_at ? new Date(t.completed_at).getTime() : null;
      return completedAt !== null && now.getTime() - completedAt > ARCHIVE_AFTER_MS ? "archive" : "done";
    }
    const deadline = new Date(t.end_time ?? t.start_time);
    if (deadline < now) return "overdue";
    const today = new Date();
    today.setHours(0, 0, 0, 0);
    const tomorrow = new Date(today);
    tomorrow.setDate(tomorrow.getDate() + 1);
    if (deadline >= today && deadline < tomorrow) return "today";
    return "planned";
  }

  const quickCounts = { all: 0, today: 0, planned: 0, overdue: 0, done: 0, archive: 0 };
  for (const t of localTasks) {
    const kind = classifyTask(t);
    quickCounts[kind]++;
    if (kind !== "archive") quickCounts.all++;
  }

  const filtered = localTasks.filter((t) => {
    const kind = classifyTask(t);
    // "Visos" is everything still in play; the archive is only under its own tab.
    if (quickFilter === "all" ? kind === "archive" : kind !== quickFilter) return false;
    if (statusFilter && t.status !== statusFilter) return false;
    if (priorityFilter && t.priority !== priorityFilter) return false;
    if (deadlineFrom || deadlineTo) {
      const deadline = new Date(t.end_time ?? t.start_time);
      if (deadlineFrom && deadline < new Date(deadlineFrom)) return false;
      if (deadlineTo && deadline > new Date(`${deadlineTo}T23:59:59`)) return false;
    }
    if (assigneeFilter && !(t.assigned_to ?? []).includes(assigneeFilter)) return false;
    if (groupFilter && t.assigned_group_id !== groupFilter) return false;
    if (search) {
      const haystack = `${t.title} ${t.description ?? ""} ${t.location ?? ""}`.toLowerCase();
      if (!haystack.includes(search.toLowerCase())) return false;
    }
    return true;
  });

  const activeFilterCount = [
    statusFilter,
    priorityFilter,
    deadlineFrom,
    deadlineTo,
    assigneeFilter,
    groupFilter,
  ].filter(Boolean).length;
  const hasActiveFilters = Boolean(search) || activeFilterCount > 0;

  function resetFilters() {
    setSearch("");
    setStatusFilter("");
    setPriorityFilter("");
    setDeadlineFrom("");
    setDeadlineTo("");
    setAssigneeFilter("");
    setGroupFilter("");
  }

  const PRIORITY_SORT_ORDER: Record<string, number> = { high: 0, medium: 1, low: 2 };
  const sorted = [...filtered].sort((a, b) => {
    // Done tasks always sink below everything still open, regardless of
    // sort mode — once a task is finished its exact deadline/priority stops
    // mattering next to what's still outstanding.
    const doneA = a.status === "done" ? 1 : 0;
    const doneB = b.status === "done" ? 1 : 0;
    if (doneA !== doneB) return doneA - doneB;

    // The archive reads newest first: what was finished most recently on top.
    if (quickFilter === "archive") {
      return (b.completed_at ?? "").localeCompare(a.completed_at ?? "");
    }
    if (sortBy === "priority") {
      return PRIORITY_SORT_ORDER[a.priority] - PRIORITY_SORT_ORDER[b.priority];
    }
    return (
      new Date(a.end_time ?? a.start_time).getTime() -
      new Date(b.end_time ?? b.start_time).getTime()
    );
  });

  function moveTaskStatus(taskId: string, status: string) {
    const previous = localTasks.find((t) => t.id === taskId);
    const previousStatus = previous?.status;
    // Mirrors the database trigger, so a task just ticked off stays in "Visos".
    const completed_at =
      status !== "done" ? null : previous?.status === "done" ? previous.completed_at : new Date().toISOString();
    setLocalTasks((prev) => prev.map((t) => (t.id === taskId ? { ...t, status, completed_at } : t)));
    updateTaskStatus(taskId, status).then((result) => {
      if (result?.error) {
        // Put the task back where it was — the change wasn't saved.
        if (previous && previousStatus) {
          setLocalTasks((prev) =>
            prev.map((t) => (t.id === taskId ? { ...t, status: previousStatus, completed_at: previous.completed_at } : t)),
          );
        }
        showToast(result.error, "error");
        return;
      }
      router.refresh();
      showToast(`Statusas: ${STATUS_LABELS[status]}`);
    });
  }

  // The ✕ button asks first; after that the task disappears at once and the
  // toast offers "Atšaukti" for a few seconds, and only then is it really
  // deleted.
  const pendingDeletes = useRef(new Map<string, { timer: ReturnType<typeof setTimeout>; commit: () => void }>());

  // Leaving the page inside the undo window still deletes.
  useEffect(() => {
    const pending = pendingDeletes.current;
    const flush = () => {
      for (const { timer, commit } of pending.values()) {
        clearTimeout(timer);
        commit();
      }
    };
    window.addEventListener("pagehide", flush);
    return () => {
      window.removeEventListener("pagehide", flush);
      flush();
    };
  }, []);

  function deleteTaskQuickly(task: Task) {
    const removed = localTasks.filter((t) => t.id === task.id);
    const forgetPending = () =>
      setPendingDeleteIds((prev) => {
        const next = new Set(prev);
        next.delete(task.id);
        return next;
      });

    setLocalTasks((prev) => prev.filter((t) => t.id !== task.id));
    setPendingDeleteIds((prev) => new Set([...prev, task.id]));

    const commit = () => {
      pendingDeletes.current.delete(task.id);
      const formData = new FormData();
      formData.set("task_id", task.id);
      deleteTask(formData).then((result) => {
        forgetPending();
        if (result?.error) {
          // Not deleted — bring the row back.
          setLocalTasks((prev) => [...prev, ...removed]);
          showToast(result.error, "error");
          return;
        }
        router.refresh();
      });
    };

    pendingDeletes.current.set(task.id, { timer: setTimeout(commit, UNDO_DELETE_MS), commit });

    showToast("Užduotis ištrinta", "success", {
      durationMs: UNDO_DELETE_MS,
      action: {
        label: "Atšaukti",
        onAction: () => {
          const pending = pendingDeletes.current.get(task.id);
          if (!pending) return;
          clearTimeout(pending.timer);
          pendingDeletes.current.delete(task.id);
          setLocalTasks((prev) => [...prev, ...removed]);
          forgetPending();
        },
      },
    });
  }

  // A task moved to another day, keeping its time of day and length. A done
  // task moved onto a day (dragged out of "Atlikta" on the board) is reopened.
  function postponeTask(task: Task, days: number, message?: (start: Date) => string) {
    const start = new Date(task.start_time);
    const today = zonedDateString();
    let newStart = atZonedDay(start, addDays(today, days));
    // Moved to today but its hour has already passed: the next whole hour,
    // or it would land straight back among the overdue ones.
    if (days === 0 && newStart < new Date()) {
      const lastMinuteToday = new Date(startOfZonedDay(addDays(today, 1)).getTime() - 60_000);
      newStart = new Date(Math.min(nextZonedHour().getTime(), lastMinuteToday.getTime()));
    }
    const shiftMs = newStart.getTime() - start.getTime();
    const newEnd = task.end_time ? new Date(new Date(task.end_time).getTime() + shiftMs) : null;
    const reopen = task.status === "done";
    const previous = {
      start_time: task.start_time,
      end_time: task.end_time,
      status: task.status,
      completed_at: task.completed_at,
    };

    setLocalTasks((prev) =>
      prev.map((t) =>
        t.id === task.id
          ? {
              ...t,
              start_time: newStart.toISOString(),
              end_time: newEnd ? newEnd.toISOString() : null,
              ...(reopen ? { status: "todo", completed_at: null } : {}),
            }
          : t,
      ),
    );

    const formData = new FormData();
    formData.set("task_id", task.id);
    formData.set("start_time", toDatetimeLocalValue(newStart));
    if (newEnd) formData.set("end_time", toDatetimeLocalValue(newEnd));
    if (reopen) formData.set("status", "todo");

    updateTask(formData).then((result) => {
      if (result?.error) {
        setLocalTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, ...previous } : t)));
        showToast(result.error, "error");
        return;
      }
      showToast(message ? message(newStart) : `Atidėta iki ${formatShortDate(newStart.toISOString())}`);
      router.refresh();
    });
  }

  // One field changed straight from the board (a card dropped into another
  // type or priority column).
  function patchTaskField(task: Task, field: "task_type" | "priority", value: string | null, message: string) {
    const apply = (t: Task, v: string | null): Task =>
      field === "priority" ? { ...t, priority: v ?? t.priority } : { ...t, task_type: v };
    const previousValue = task[field];

    setLocalTasks((prev) => prev.map((t) => (t.id === task.id ? apply(t, value) : t)));

    const formData = new FormData();
    formData.set("task_id", task.id);
    formData.set(field, value ?? "");

    updateTask(formData).then((result) => {
      if (result?.error) {
        setLocalTasks((prev) => prev.map((t) => (t.id === task.id ? apply(t, previousValue) : t)));
        showToast(result.error, "error");
        return;
      }
      showToast(message);
      router.refresh();
    });
  }

  // "⏰ Atidėti" chip on overdue tasks the person may edit.
  function renderPostpone(task: Task, canEditTask: boolean) {
    if (!canEditTask || classifyTask(task) !== "overdue") return null;
    return (
      <TaskRowMenu
        label="Atidėti užduotį"
        trigger="⏰ Atidėti"
        triggerClassName="rounded-md border border-navy-900/10 bg-white px-1.5 py-0.5 text-[10px] font-medium text-navy-950/60 hover:bg-navy-50 hover:text-navy-950"
        items={POSTPONE_OPTIONS.map((option) => ({
          icon: "⏰",
          label: option.label,
          onSelect: () => postponeTask(task, option.days),
        }))}
      />
    );
  }

  // Done and delete, side by side — the two things a row is acted on with.
  function renderRowActions(task: Task, canEditTask: boolean) {
    const isDone = task.status === "done";
    return (
      <div className="flex items-center gap-0.5">
        <button
          type="button"
          onClick={() => moveTaskStatus(task.id, isDone ? "todo" : "done")}
          title={isDone ? "Grąžinti į neatliktas" : "Pažymėti kaip atliktą"}
          aria-label={isDone ? "Grąžinti į neatliktas" : "Pažymėti kaip atliktą"}
          className={`flex h-7 w-7 items-center justify-center rounded-lg border text-sm transition ${
            isDone
              ? "border-emerald-500 bg-emerald-500 text-white"
              : "border-navy-900/15 text-transparent hover:border-emerald-500 hover:bg-emerald-50 hover:text-emerald-600"
          }`}
        >
          ✓
        </button>
        {canEditTask && (
          <button
            type="button"
            onClick={() => setConfirmDelete(task)}
            title="Ištrinti užduotį"
            aria-label="Ištrinti užduotį"
            className="flex h-7 w-7 items-center justify-center rounded-lg text-sm text-navy-950/30 transition hover:bg-red-50 hover:text-red-600"
          >
            ✕
          </button>
        )}
      </div>
    );
  }

  // Typing a title into the "add" row and pressing Enter creates the task
  // straight away (starting at the next whole hour, assigned to you); the
  // chips next to it set what kind of work it is.
  async function handleQuickCreate(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const title = quickTitle.trim();
    if (!title || quickCreating) return;

    const formData = new FormData();
    formData.set("title", title);
    formData.set("start_time", toDatetimeLocalValue(nextZonedHour()));
    formData.set("priority", "medium");
    formData.set("assignee_type", "user");
    formData.set("assigned_to", currentUserId);
    if (quickType) formData.set("task_type", quickType);

    setQuickCreating(true);
    try {
      const result = await createTask(formData);
      if (result?.error) {
        showToast(result.error, "error");
        return;
      }
      setQuickTitle("");
      setQuickType("");
      router.refresh();
      showToast("Užduotis sukurta");
    } finally {
      setQuickCreating(false);
    }
  }

  function renderObjectChip(task: Task, canEditTask: boolean) {
    const listing = task.listing_id ? listingById[task.listing_id] : null;
    if (!listing) {
      return canEditTask ? (
        <span className="text-[11px] text-navy-950/35 opacity-0 group-hover:opacity-100">+ Objektas</span>
      ) : null;
    }
    return (
      <span className="flex min-w-0 items-center gap-1" title={listing.label}>
        {listing.thumbnailUrl ? (
          // eslint-disable-next-line @next/next/no-img-element -- small signed-URL thumbnail
          <img
            src={listing.thumbnailUrl}
            alt=""
            loading="lazy"
            className="h-5 w-7 shrink-0 rounded object-cover ring-1 ring-navy-900/10"
          />
        ) : (
          <span className="flex h-5 w-7 shrink-0 items-center justify-center rounded bg-navy-100 text-[10px]">
            🏠
          </span>
        )}
        <span className="max-w-[150px] truncate">{listing.label}</span>
      </span>
    );
  }

  function renderContactChip(task: Task, canEditTask: boolean) {
    const contact = task.client_id
      ? clientById[task.client_id]
      : task.partner_id
        ? partnerById[task.partner_id]
        : null;
    if (!contact) {
      return canEditTask ? (
        <span className="text-[11px] text-navy-950/35 opacity-0 group-hover:opacity-100">+ Kontaktas</span>
      ) : null;
    }
    return (
      <span className="flex min-w-0 items-center gap-1" title={contact.label}>
        <ContactInitials name={contact.label} photoUrl={contact.photoUrl} size={18} />
        <span className="max-w-[140px] truncate">{contact.label}</span>
      </span>
    );
  }

  const shownTasks = sorted.slice(0, visibleCount);
  const hiddenCount = sorted.length - shownTasks.length;

  function renderRows(): React.ReactNode[] {
    return shownTasks.map((task) => {
      // Matches the "Creators, owners and admins update tasks" RLS policy —
      // an assignee/group-member/shared-with viewer can see this row but
      // saving an edit would be rejected, so don't offer the button.
      const canEditTask = task.created_by === currentUserId || canAssignOthers;
      const isDone = task.status === "done";
      const accent = PRIORITY_COLORS[task.priority]?.dot ?? null;
      const remaining = timeRemaining(task.end_time ?? task.start_time, task.status, task.completed_at);
      const cell = "border-y border-navy-900/[0.07] bg-white px-2 py-1.5 transition-colors group-hover:bg-navy-50/80";

      return (
        <tr
          key={task.id}
          onClick={() => router.push(`/dashboard/tasks/${task.id}`)}
          title="Spausk, kad atidarytum užduotį"
          className={`group cursor-pointer ${isDone ? "opacity-55" : ""}`}
        >
          <td
            className={`${cell} w-[7%] rounded-l-lg border-l pl-2`}
            style={accent ? { boxShadow: `inset 3px 0 0 0 ${accent}` } : undefined}
            onClick={(e) => e.stopPropagation()}
          >
            {renderRowActions(task, canEditTask)}
          </td>

          <td className={cell}>
            <div className="flex min-w-0 flex-col gap-0.5">
              <span className="flex items-center gap-1.5">
                {task.task_type && (
                  <span
                    className={`shrink-0 rounded px-1 py-px text-[10px] font-semibold ${TASK_TYPE_BADGE_CLASSES[task.task_type] ?? ""}`}
                  >
                    {TASK_TYPE_LABELS[task.task_type]}
                  </span>
                )}
                <span className={`truncate font-medium text-navy-950 ${isDone ? "text-xs" : "text-sm"}`}>
                  {task.title}
                </span>
              </span>

              <span
                className="flex min-w-0 items-center gap-x-2.5 overflow-hidden text-[11px] whitespace-nowrap text-navy-950/55"
                onClick={(e) => e.stopPropagation()}
              >
                <FieldPopover label="NT objektas" disabled={!canEditTask} width={400} trigger={renderObjectChip(task, canEditTask)}>
                  {(close) => <ListingEditor task={task} listings={listings} close={close} />}
                </FieldPopover>
                <FieldPopover label="Kontaktas" disabled={!canEditTask} width={400} trigger={renderContactChip(task, canEditTask)}>
                  {(close) => <ContactEditor task={task} clients={clients} partners={partners} close={close} />}
                </FieldPopover>
                {task.location && <span className="max-w-[160px] truncate">📍 {task.location}</span>}
              </span>
            </div>
          </td>

          <td className={`${cell} w-[14%] whitespace-nowrap`} onClick={(e) => e.stopPropagation()}>
            <FieldPopover
              label="Terminas"
              disabled={!canEditTask}
              width={300}
              trigger={
                <span className="block">
                  <span className="block text-[11px] text-navy-950/80">
                    {formatShortDate(task.start_time)}
                  </span>
                  <span className={`block text-[10px] ${remaining.className}`}>{remaining.label}</span>
                </span>
              }
            >
              {(close) => <TermEditor task={task} close={close} />}
            </FieldPopover>
            <div className="mt-0.5 empty:hidden">{renderPostpone(task, canEditTask)}</div>
          </td>

          <td className={`${cell} w-[11%] whitespace-nowrap`} onClick={(e) => e.stopPropagation()}>
            <Select
              value={task.status}
              onChange={(e) => moveTaskStatus(task.id, e.target.value)}
              aria-label="Statusas"
              className={`w-full cursor-pointer appearance-none rounded-md px-2 py-1 text-center text-[11px] font-semibold shadow-sm focus:ring-2 focus:ring-navy-500/30 focus:outline-none ${
                task.status === "done" ? "bg-emerald-500 text-white" : "bg-rose-500 text-white"
              }`}
            >
              {TASK_STATUSES.map((s) => (
                <option key={s.value} value={s.value} className="bg-white text-navy-950">
                  {s.label}
                </option>
              ))}
            </Select>
          </td>

          <td className={`${cell} w-[11%] whitespace-nowrap`} onClick={(e) => e.stopPropagation()}>
            <FieldPopover label="Prioritetas" disabled={!canEditTask} width={200} trigger={<PriorityFlag priority={task.priority} />}>
              {(close) => <PriorityEditor task={task} close={close} />}
            </FieldPopover>
          </td>

          <td className={`${cell} w-[13%]`} onClick={(e) => e.stopPropagation()}>
            <FieldPopover
              label="Priskirta"
              disabled={!(canEditTask && canAssignOthers)}
              width={320}
              trigger={renderAssigneeList(task, canEditTask && canAssignOthers)}
            >
              {(close) => (
                <AssigneeEditor
                  task={task}
                  orgMembers={orgMembers}
                  groups={groups}
                  currentUserId={currentUserId}
                  close={close}
                />
              )}
            </FieldPopover>
          </td>

          <td className={`${cell} w-[3%] rounded-r-lg border-r px-1 text-right`} onClick={(e) => e.stopPropagation()}>
            <TaskRowMenu
              items={[
                {
                  icon: "📝",
                  label: canEditTask ? "Atidaryti ir redaguoti" : "Atidaryti",
                  onSelect: () => router.push(`/dashboard/tasks/${task.id}`),
                },
                ...(canEditTask
                  ? [{ icon: "✏️", label: "Greitas redagavimas", onSelect: () => setModal({ task }) }]
                  : []),
              ]}
            />
          </td>
        </tr>
      );
    });
  }

  // Phone rendering of the same list: each task becomes a card carrying the
  // fields that matter at a glance, with the same per-row actions.
  function renderCards(): React.ReactNode[] {
    return shownTasks.map((task) => {
      const canEditTask = task.created_by === currentUserId || canAssignOthers;
      const remaining = timeRemaining(task.end_time ?? task.start_time, task.status, task.completed_at);
      const isDone = task.status === "done";

      return (
        <div
          key={task.id}
          className={`rounded-xl border border-navy-900/10 bg-white p-2.5 ${isDone ? "opacity-55" : ""}`}
        >
          <div className="flex items-start justify-between gap-2">
            <button
              type="button"
              onClick={() => router.push(`/dashboard/tasks/${task.id}`)}
              className="flex min-w-0 flex-1 items-start gap-2 text-left"
            >
              <span
                className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${PRIORITY_DOT_CLASSES[task.priority]}`}
                title={PRIORITY_LABELS[task.priority]}
              />
              <span className="min-w-0">
                <span className={`block font-medium text-navy-950 ${isDone ? "text-xs" : "text-sm"}`}>
                  {task.title}
                </span>
                <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] text-navy-950/55">
                  {task.listing_id && listingById[task.listing_id] && (
                    <span className="max-w-[150px] truncate">🏠 {listingById[task.listing_id].label}</span>
                  )}
                  {task.client_id && clientById[task.client_id] && (
                    <span className="max-w-[150px] truncate">👤 {clientById[task.client_id].label}</span>
                  )}
                  {task.partner_id && partnerById[task.partner_id] && (
                    <span className="max-w-[150px] truncate">🛠️ {partnerById[task.partner_id].label}</span>
                  )}
                  {task.location && <span className="max-w-[150px] truncate">📍 {task.location}</span>}
                </span>
              </span>
            </button>

            <div className="shrink-0">{renderRowActions(task, canEditTask)}</div>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <span className={`badge ${STATUS_BADGE_CLASSES[task.status]}`}>{STATUS_LABELS[task.status]}</span>
            <span className={`badge ${PRIORITY_BADGE_CLASSES[task.priority]}`}>{PRIORITY_LABELS[task.priority]}</span>
            <span className={`text-xs ${remaining.className}`}>{remaining.label}</span>
            {renderPostpone(task, canEditTask)}
          </div>

          <div className="mt-2 flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-navy-900/[0.06] pt-2 text-xs text-navy-950/60">
            <span className="flex items-center gap-1.5">{assigneeDisplay(task, 16)}</span>
            <span className="text-navy-950/45">{formatDate(task.start_time)}</span>
          </div>
        </div>
      );
    });
  }

  // Which "when" column of the board a task sits in, by Lithuanian calendar day.
  function termColumn(t: Task): "overdue" | "today" | "tomorrow" | "later" | "done" {
    if (t.status === "done") return "done";
    const deadline = new Date(t.end_time ?? t.start_time);
    if (deadline < new Date()) return "overdue";
    const today = zonedDateString();
    const day = zonedDateString(deadline);
    if (day === today) return "today";
    if (day === addDays(today, 1)) return "tomorrow";
    return "later";
  }

  function boardColumns(): BoardColumn[] {
    const today = zonedDateString();
    const newTask = (prefill: TaskPrefill) => () => setModal({ task: null, prefill });

    if (boardGroup === "type") {
      return [
        ...TASK_TYPES.map((type) => ({
          key: type.value as string,
          label: type.label as string,
          accent: eventColor(type.value).dot,
          tasks: sorted.filter((t) => t.task_type === type.value),
          droppable: true,
          hint: `Taps „${type.label}“`,
          onAdd: newTask({ task_type: type.value }),
        })),
        {
          key: "none",
          label: "Be tipo",
          accent: eventColor(null).dot,
          tasks: sorted.filter((t) => !t.task_type || !TASK_TYPE_LABELS[t.task_type]),
          droppable: true,
          hint: "Tipas bus nuimtas",
          onAdd: newTask({}),
        },
      ];
    }

    if (boardGroup === "priority") {
      return [...TASK_PRIORITIES].reverse().map((p) => ({
        key: p.value as string,
        label: p.label as string,
        accent: PRIORITY_COLORS[p.value].dot,
        tasks: sorted.filter((t) => t.priority === p.value),
        droppable: true,
        hint: `Prioritetas taps „${p.label}“`,
        onAdd: newTask({ priority: p.value }),
      }));
    }

    const inColumn = (key: string) => sorted.filter((t) => termColumn(t) === key);
    return [
      { key: "overdue", label: "Vėluoja", accent: "#ef4444", tasks: inColumn("overdue"), droppable: false },
      {
        key: "today",
        label: "Šiandien",
        accent: "#f59e0b",
        tasks: inColumn("today"),
        droppable: true,
        hint: "Terminas bus perkeltas į šiandien",
        onAdd: newTask({ start: toDatetimeLocalValue(nextZonedHour()) }),
      },
      {
        key: "tomorrow",
        label: "Rytoj",
        accent: "#2563eb",
        tasks: inColumn("tomorrow"),
        droppable: true,
        hint: "Terminas bus perkeltas į rytojų",
        onAdd: newTask({ start: `${addDays(today, 1)}T10:00` }),
      },
      {
        key: "later",
        label: "Vėliau",
        accent: "#5c80c5",
        tasks: inColumn("later"),
        droppable: true,
        hint: "Bus atidėta savaitei",
        onAdd: newTask({ start: `${addDays(today, 7)}T10:00` }),
      },
      { key: "done", label: "Atlikta", accent: "#10b981", tasks: inColumn("done"), droppable: true, hint: "Bus pažymėta kaip atlikta" },
    ];
  }

  function handleBoardDrop(task: Task, columnKey: string) {
    if (boardGroup === "type") {
      const type = columnKey === "none" ? null : columnKey;
      patchTaskField(task, "task_type", type, type ? `Tipas: ${TASK_TYPE_LABELS[type]}` : "Tipas nuimtas");
      return;
    }
    if (boardGroup === "priority") {
      patchTaskField(task, "priority", columnKey, `Prioritetas: ${PRIORITY_LABELS[columnKey]}`);
      return;
    }
    if (columnKey === "done") {
      moveTaskStatus(task.id, "done");
      return;
    }
    const days = columnKey === "today" ? 0 : columnKey === "tomorrow" ? 1 : 7;
    postponeTask(task, days, (start) => `Terminas: ${formatShortDate(start.toISOString())}`);
  }

  // A board card: priority as the stripe down the left, then who/what the
  // task is about, its kind, and when — with the people doing it on the right.
  function renderBoardCard(task: Task) {
    const canEditTask = task.created_by === currentUserId || canAssignOthers;
    const isDone = task.status === "done";
    const remaining = timeRemaining(task.end_time ?? task.start_time, task.status, task.completed_at);
    const contactChip = renderContactChip(task, false);
    const objectChip = renderObjectChip(task, false);
    const postpone = renderPostpone(task, canEditTask);
    const assignees = task.assigned_to ?? [];

    return (
      <article
        onClick={() => router.push(`/dashboard/tasks/${task.id}`)}
        className={`group cursor-grab rounded-lg border border-l-4 border-navy-900/[0.08] bg-white py-2 pr-2 pl-2.5 shadow-[0_1px_2px_rgba(13,25,56,0.06)] transition hover:shadow-md active:cursor-grabbing ${
          isDone ? "opacity-60" : ""
        }`}
        style={{ borderLeftColor: PRIORITY_COLORS[task.priority]?.dot }}
      >
        <div className="flex items-start gap-1.5">
          <p
            className={`line-clamp-2 min-w-0 flex-1 pt-0.5 text-[13px] leading-snug font-medium ${
              isDone ? "text-navy-950/55 line-through" : "text-navy-950"
            }`}
          >
            {task.title}
          </p>
          <span
            onClick={(e) => e.stopPropagation()}
            className={`-mt-0.5 shrink-0 ${isDone ? "" : "focus-within:opacity-100 lg:opacity-0 lg:group-hover:opacity-100"}`}
          >
            {renderRowActions(task, canEditTask)}
          </span>
        </div>

        {(contactChip || objectChip) && (
          <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-navy-950/60">
            {contactChip}
            {objectChip}
          </div>
        )}

        {(task.task_type || task.location) && (
          <div className="mt-1.5 flex min-w-0 flex-wrap items-center gap-1">
            {task.task_type && TASK_TYPE_LABELS[task.task_type] && (
              <span className={`badge ${TASK_TYPE_BADGE_CLASSES[task.task_type] ?? ""}`}>
                {TASK_TYPE_LABELS[task.task_type]}
              </span>
            )}
            {task.location && (
              <span className="max-w-full truncate text-[11px] text-navy-950/50" title={task.location}>
                📍 {task.location}
              </span>
            )}
          </div>
        )}

        <div className="mt-2 flex items-center gap-2 text-[11px] text-navy-950/50">
          <span className={isDone ? "" : remaining.className}>
            {isDone ? remaining.label : formatShortDate(task.start_time)}
          </span>
          {!isDone && task.reminder_minutes !== null && (
            <span title="Priminimas nustatytas" aria-label="Priminimas nustatytas">
              🔔
            </span>
          )}
          {postpone && (
            <span onClick={(e) => e.stopPropagation()} className="empty:hidden">
              {postpone}
            </span>
          )}
          <span className="ml-auto flex shrink-0 items-center -space-x-1.5">
            {task.assigned_group_id ? (
              <span
                className="max-w-[90px] truncate rounded-full bg-navy-100 px-1.5 py-0.5 text-[10px] font-medium text-navy-950/70"
                title={groupById[task.assigned_group_id] ?? "Grupė"}
              >
                👥 {groupById[task.assigned_group_id] ?? "Grupė"}
              </span>
            ) : (
              <>
                {assignees.slice(0, 3).map((id) => {
                  const info = creatorInfo(id);
                  return (
                    <span
                      key={id}
                      className="rounded-full ring-2 ring-white"
                      title={id === currentUserId ? "Aš" : memberLabel(info.fullName, info.email)}
                    >
                      <Avatar id={id} email={info.email} fullName={info.fullName} avatarUrl={info.avatarUrl} size={20} />
                    </span>
                  );
                })}
                {assignees.length > 3 && (
                  <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-navy-100 px-1 text-[10px] font-medium text-navy-950/60 ring-2 ring-white">
                    +{assignees.length - 3}
                  </span>
                )}
              </>
            )}
          </span>
        </div>
      </article>
    );
  }

  const QUICK_FILTERS: { key: typeof quickFilter; label: string }[] = [
    { key: "all", label: "Visos" },
    { key: "today", label: "Šiandien" },
    { key: "planned", label: "Suplanuota" },
    { key: "overdue", label: "Vėluoja" },
    { key: "done", label: "Užbaigta" },
    { key: "archive", label: "Archyvas" },
  ];

  return (
    <div className="flex flex-col gap-3 sm:h-full sm:min-h-0">
      <AiTaskBar
        onNeedsDetails={(prefill) => setModal({ task: null, prefill })}
      />

      <div className="card shrink-0 p-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          {/* The quick filters live here, at the top, instead of in a column
              of their own — the table needs every pixel of width it can get. */}
          <div className="flex flex-wrap items-center gap-1">
            {QUICK_FILTERS.map((qf) => (
              <button
                key={qf.key}
                type="button"
                onClick={() => setQuickFilter(qf.key)}
                className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium whitespace-nowrap transition-colors ${
                  quickFilter === qf.key
                    ? "bg-navy-900 text-white"
                    : "text-navy-950/60 hover:bg-navy-50"
                }`}
              >
                {qf.label}
                <span className={quickFilter === qf.key ? "text-white/70" : "text-navy-950/35"}>
                  {quickCounts[qf.key]}
                </span>
              </button>
            ))}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <div className="tab-group">
              <button
                type="button"
                onClick={() => setView("list")}
                className={`tab ${view === "list" ? "tab-active" : ""}`}
              >
                Sąrašas
              </button>
              <button
                type="button"
                onClick={() => setView("board")}
                className={`tab ${view === "board" ? "tab-active" : ""}`}
              >
                Lenta
              </button>
            </div>
            {view === "board" && (
              <Select
                value={boardGroup}
                onChange={(e) => setBoardGroup(e.target.value as "term" | "type" | "priority")}
                aria-label="Lentos stulpeliai"
                className="filter-control"
              >
                <option value="term">Stulpeliai: terminas</option>
                <option value="type">Stulpeliai: tipas</option>
                <option value="priority">Stulpeliai: prioritetas</option>
              </Select>
            )}

            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Ieškoti"
              className="filter-search sm:w-44 sm:flex-none"
            />
            <Select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as "deadline" | "priority")}
              aria-label="Rūšiuoti"
              className="filter-control"
            >
              <option value="deadline">Pagal datą</option>
              <option value="priority">Pagal prioritetą</option>
            </Select>
            <button
              type="button"
              onClick={() => setFiltersOpen((v) => !v)}
              aria-expanded={filtersOpen}
              className={`filter-control flex items-center gap-1.5 ${
                filtersOpen || activeFilterCount > 0 ? "border-navy-900 bg-navy-900 text-white" : ""
              }`}
            >
              Filtrai{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
            </button>
            <button type="button" onClick={() => setModal({ task: null })} className="filter-btn">
              + Nauja užduotis
            </button>
          </div>
        </div>

        {filtersOpen && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-navy-900/[0.06] pt-2.5">
            <Select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} className="filter-control">
              <option value="">Visi statusai</option>
              {TASK_STATUSES.map((s) => (
                <option key={s.value} value={s.value}>
                  {s.label}
                </option>
              ))}
            </Select>

            <Select value={priorityFilter} onChange={(e) => setPriorityFilter(e.target.value)} className="filter-control">
              <option value="">Visi prioritetai</option>
              {TASK_PRIORITIES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </Select>

            <div className="flex items-center gap-1.5">
              <span className="text-xs text-navy-950/50">Nuo</span>
              <input
                type="date"
                value={deadlineFrom}
                onChange={(e) => setDeadlineFrom(e.target.value)}
                title="Terminas nuo"
                className="filter-control"
              />
            </div>

            <div className="flex items-center gap-1.5">
              <span className="text-xs text-navy-950/50">Iki</span>
              <input
                type="date"
                value={deadlineTo}
                onChange={(e) => setDeadlineTo(e.target.value)}
                title="Terminas iki"
                className="filter-control"
              />
            </div>

            {orgMembers.length > 0 && (
              <Select value={assigneeFilter} onChange={(e) => setAssigneeFilter(e.target.value)} className="filter-control">
                <option value="">Visi vykdytojai</option>
                <option value={currentUserId}>Man</option>
                {orgMembers.map((m) => (
                  <option key={m.id} value={m.id}>
                    {memberLabel(m.full_name, m.email)}
                  </option>
                ))}
              </Select>
            )}

            {groups.length > 0 && (
              <Select value={groupFilter} onChange={(e) => setGroupFilter(e.target.value)} className="filter-control">
                <option value="">Visos grupės</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </Select>
            )}

            {hasActiveFilters && (
              <button type="button" onClick={resetFilters} className="filter-btn-ghost">
                Išvalyti
              </button>
            )}
          </div>
        )}
      </div>

      <div
        className={`pb-6 sm:min-h-0 sm:flex-1 sm:pb-4 ${view === "list" ? "sm:overflow-y-auto" : "sm:overflow-hidden"}`}
      >
        {view === "list" ? (
          <>
            {/* Quick add, with the four kinds of work one click away. */}
            <form
              onSubmit={handleQuickCreate}
              className="mb-2 flex flex-wrap items-center gap-2 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/50 px-3 py-2"
            >
              <span className="text-lg leading-none text-emerald-600">+</span>
              <input
                type="text"
                value={quickTitle}
                onChange={(e) => setQuickTitle(e.target.value)}
                disabled={quickCreating}
                enterKeyHint="done"
                placeholder="Nauja užduotis — įrašyk ir spausk Enter"
                aria-label="Nauja užduotis"
                className="min-w-40 flex-1 bg-transparent text-sm text-navy-950 outline-none placeholder:text-emerald-800/50"
              />
              <div className="flex flex-wrap items-center gap-1">
                {TASK_TYPES.map((type) => (
                  <button
                    key={type.value}
                    type="button"
                    onClick={() => setQuickType((prev) => (prev === type.value ? "" : type.value))}
                    className={`rounded-md px-2 py-1 text-[11px] font-semibold transition ${
                      quickType === type.value
                        ? `${TASK_TYPE_BADGE_CLASSES[type.value]} ring-2 ring-navy-900/20`
                        : "bg-white text-navy-950/50 hover:bg-navy-50"
                    }`}
                  >
                    {type.label}
                  </button>
                ))}
              </div>
              {quickCreating ? (
                <span className="text-xs text-navy-950/45">Kuriama...</span>
              ) : (
                <button
                  type="button"
                  onClick={() => setModal({ task: null, prefill: quickType ? { task_type: quickType, title: quickTitle } : { title: quickTitle } })}
                  className="text-xs text-navy-950/45 hover:text-navy-950 hover:underline"
                >
                  Išsamiau…
                </button>
              )}
            </form>

            <div className="space-y-2 lg:hidden">
              {renderCards()}
              {sorted.length === 0 && (
                <p className="card p-4 text-sm text-navy-950/45">
                  {tasks.length === 0
                  ? "Užduočių dar nėra. Įrašyk pirmą laukelyje aukščiau arba spausk „+ Nauja užduotis“."
                  : quickFilter === "archive" && !hasActiveFilters
                    ? "Archyvas tuščias. Atliktos užduotys čia atsiranda po 2 dienų."
                    : "Užduočių pagal šiuos filtrus nerasta."}
                </p>
              )}
            </div>

            {/* No min-width and no sideways scrolling: every column either
                truncates or wraps. */}
            <div className="hidden overflow-hidden rounded-xl border border-navy-900/[0.06] bg-navy-50/60 px-2 pb-1.5 lg:block">
              <table className="w-full table-fixed border-separate border-spacing-y-1 text-sm">
                <thead>
                  <tr className="text-left text-[11px] font-medium text-navy-950/45">
                    <th className="w-[7%] px-2 pt-2 pb-0.5" />
                    <th className="px-2 pt-2 pb-0.5">Užduotis</th>
                    <th className="w-[14%] px-2 pt-2 pb-0.5">Terminas</th>
                    <th className="w-[11%] px-2 pt-2 pb-0.5">Statusas</th>
                    <th className="w-[11%] px-2 pt-2 pb-0.5">Prioritetas</th>
                    <th className="w-[13%] px-2 pt-2 pb-0.5">Priskirta</th>
                    <th className="w-[3%] px-1 pt-2 pb-0.5" />
                  </tr>
                </thead>
                <tbody>
                  {renderRows()}
                  {sorted.length === 0 && (
                    <tr>
                      <td colSpan={7} className="rounded-lg border border-navy-900/[0.07] bg-white p-4 text-sm text-navy-950/40">
                        {tasks.length === 0
                  ? "Užduočių dar nėra. Įrašyk pirmą laukelyje aukščiau arba spausk „+ Nauja užduotis“."
                  : quickFilter === "archive" && !hasActiveFilters
                    ? "Archyvas tuščias. Atliktos užduotys čia atsiranda po 2 dienų."
                    : "Užduočių pagal šiuos filtrus nerasta."}
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>

            {hiddenCount > 0 && (
              <div className="flex justify-center pt-1">
                <button
                  type="button"
                  onClick={() => setVisibleCount((n) => n + LIST_PAGE_SIZE)}
                  className="btn-secondary btn-sm"
                >
                  Rodyti daugiau ({hiddenCount})
                </button>
              </div>
            )}
          </>
        ) : (
          <TaskBoard columns={boardColumns()} onDropTask={handleBoardDrop} renderCard={renderBoardCard} />
        )}
      </div>

      {confirmDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="absolute inset-0" onClick={() => setConfirmDelete(null)} />
          <div className="card relative z-10 w-full max-w-sm space-y-4 p-5">
            <div>
              <p className="text-sm font-semibold text-navy-950">Ištrinti užduotį?</p>
              <p className="mt-1 text-sm text-navy-950/60">
                „{confirmDelete.title}“ bus ištrinta. Iškart po to dar galėsi atšaukti.
              </p>
            </div>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmDelete(null)} className="btn-secondary btn-sm">
                Atšaukti
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteTaskQuickly(confirmDelete);
                  setConfirmDelete(null);
                }}
                className="btn-danger btn-sm"
              >
                Ištrinti
              </button>
            </div>
          </div>
        </div>
      )}

      {modal && (
        <TaskModal
          task={modal.task}
          prefill={modal.prefill ?? null}
          orgId={orgId}
          orgMembers={orgMembers}
          groups={groups}
          clients={clients}
          listings={listings}
          partners={partners}
          templates={templates}
          currentUserId={currentUserId}
          canAssignOthers={canAssignOthers}
          onClose={() => setModal(null)}
        />
      )}
    </div>
  );
}
