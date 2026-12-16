"use client";

import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import { updateTask } from "../tasks/actions";
import { showToast } from "../toast";
import { memberLabel } from "../member-label";
import type { OrgMember } from "../get-org-members";
import type { ContactOption, Group, ListingOption } from "../tasks/task-constants";
import { TASK_TYPES, TASK_TYPE_LABELS } from "../tasks/task-constants";
import { parseZonedDateTime, zonedDateString, zonedMinutesOfDay } from "@/lib/time-zone";
import {
  MONTH_LABELS,
  WEEKDAY_LABELS,
  WEEKDAY_LABELS_LONG,
  MONTH_LABELS_GENITIVE,
  addMonths,
  dateTimeValue,
  dayOfMonth,
  daysBetween,
  formatDayLabel,
  formatMinutes,
  formatMinutesShort,
  monthGridDays,
  monthOf,
  shiftDay,
  startOfMonth,
  startOfWeek,
  weekdayIndex,
  yearOf,
  zoneLabel,
} from "./calendar-date-utils";
import {
  ALL_DAY_MIN_HEIGHT,
  COMPACT_BLOCK_HEIGHT,
  DAY_HEADER_HEIGHT,
  FIRST_VISIBLE_HOUR,
  GUTTER_WIDTH,
  HOUR_HEIGHT,
  LINE,
  LINE_STRONG,
  MINUTES_PER_DAY,
  NOW_COLOR,
  SNAP_MINUTES,
  calendarColor,
  eventColor,
} from "./calendar-theme";
import { MiniMonth } from "./mini-month";
import { EventPopover, clampPopoverPos, type PopoverState } from "./event-popover";

type CalendarView = "day" | "week" | "month";

const PHONE_QUERY = "(max-width: 639px)";

function subscribeToPhoneWidth(onChange: () => void) {
  const query = window.matchMedia(PHONE_QUERY);
  query.addEventListener("change", onChange);
  return () => query.removeEventListener("change", onChange);
}

function isPhoneWidth() {
  return window.matchMedia(PHONE_QUERY).matches;
}

function defaultView(): CalendarView {
  return isPhoneWidth() ? "day" : "week";
}

const TASK_TYPE_DRAG_MIME = "application/x-task-type";

/** How long a task lasts when it is created without an explicit end. */
const DEFAULT_DURATION: Record<string, number> = { call: 30, meeting: 60, viewing: 45, notary: 60 };
const FALLBACK_DURATION = 60;
/** Time a task gets when it lands on a day rather than on an hour. */
const DEFAULT_DAY_MINUTES = 9 * 60;

export type LocalTask = {
  id: string;
  title: string;
  start_time: string;
  end_time: string | null;
  // Null once the creator's account has been deleted — the task stays.
  created_by: string | null;
  assigned_to: string[] | null;
  assigned_group_id: string | null;
  task_type?: string | null;
  status?: string | null;
  location?: string | null;
  reminder_minutes?: number | null;
  client_id?: string | null;
  partner_id?: string | null;
  listing_id?: string | null;
};

// A task as the grid needs it: which Lithuanian day it falls on, and where
// in that day it starts and ends.
type TaskSlot = {
  task: LocalTask;
  day: string;
  startMin: number;
  endMin: number;
  /** Runs past midnight — drawn in the all-day strip, not in the hour grid. */
  spanning: boolean;
  /** Last day it covers (same as `day` unless spanning). */
  endDay: string;
  colorKey: string;
};

// Same, once it's known how many events share its column.
type PlacedTask = TaskSlot & { lane: number; lanes: number };

function durationFor(type: string | null | undefined) {
  return (type && DEFAULT_DURATION[type]) || FALLBACK_DURATION;
}

function snap(minutes: number) {
  return Math.max(0, Math.min(Math.round(minutes / SNAP_MINUTES) * SNAP_MINUTES, MINUTES_PER_DAY));
}

// Which calendar an event belongs to — its colour key when several
// calendars are shown at once.
function ownerKey(task: LocalTask) {
  if (task.assigned_group_id) return `group:${task.assigned_group_id}`;
  const first = task.assigned_to?.[0] ?? task.created_by;
  return `user:${first ?? "none"}`;
}

function place(task: LocalTask): TaskSlot {
  const start = new Date(task.start_time);
  const day = zonedDateString(start);
  const startMin = zonedMinutesOfDay(start);

  const end = task.end_time ? new Date(task.end_time) : null;
  const endDay = end ? zonedDateString(end) : day;
  const spanning = Boolean(end) && endDay !== day;

  const endMin = end && !spanning ? Math.max(zonedMinutesOfDay(end), startMin + SNAP_MINUTES) : startMin + 30;

  return {
    task,
    day,
    startMin,
    endMin: Math.min(endMin, MINUTES_PER_DAY),
    spanning,
    endDay,
    colorKey: ownerKey(task),
  };
}

// Overlapping events share the width of the column instead of hiding each
// other: every run of events that touch in time is split into lanes.
function assignLanes(items: TaskSlot[]): PlacedTask[] {
  const sorted = [...items].sort((a, b) => a.startMin - b.startMin || a.endMin - b.endMin);
  const placed: PlacedTask[] = [];

  let cluster: PlacedTask[] = [];
  let clusterEnd = -1;

  const flush = () => {
    const laneEnds: number[] = [];
    for (const item of cluster) {
      let lane = laneEnds.findIndex((end) => end <= item.startMin);
      if (lane === -1) {
        lane = laneEnds.length;
        laneEnds.push(item.endMin);
      } else {
        laneEnds[lane] = item.endMin;
      }
      item.lane = lane;
    }
    for (const item of cluster) item.lanes = laneEnds.length;
    placed.push(...cluster);
    cluster = [];
    clusterEnd = -1;
  };

  for (const item of sorted) {
    if (cluster.length > 0 && item.startMin >= clusterEnd) flush();
    cluster.push({ ...item, lane: 0, lanes: 1 });
    clusterEnd = Math.max(clusterEnd, item.endMin);
  }
  if (cluster.length > 0) flush();

  return placed;
}

// What the pointer is doing right now. Dragging out a new slot, moving an
// event to another time or day, and pulling its bottom edge are the three
// gestures Notion Calendar's grid has.
type Gesture =
  | {
      kind: "create";
      day: string;
      anchorMin: number;
      startMin: number;
      endMin: number;
      moved: boolean;
      pos: { x: number; y: number };
      origin: { x: number; y: number };
    }
  | {
      kind: "move";
      task: LocalTask;
      day: string;
      startMin: number;
      durationMin: number;
      grabOffsetMin: number;
      hasEnd: boolean;
      moved: boolean;
      pos: { x: number; y: number };
      origin: { x: number; y: number };
    }
  | {
      kind: "resize";
      task: LocalTask;
      day: string;
      startMin: number;
      endMin: number;
      moved: boolean;
      pos: { x: number; y: number };
      origin: { x: number; y: number };
    };

/** Where a dragged type chip would land. */
type DropPreview = { day: string; startMin: number; endMin: number; type: string };

type CalendarOption = { key: string; label: string; memberIds: string[] };

export function LocalCalendar({
  tasks,
  orgMembers,
  groups,
  clients,
  listings,
  partners,
  currentUserId,
  currentUserRole,
  groupMemberships,
  today,
}: {
  tasks: LocalTask[];
  orgMembers: OrgMember[];
  groups: Group[];
  clients: ContactOption[];
  listings: ListingOption[];
  partners: ContactOption[];
  currentUserId: string;
  currentUserRole: string;
  groupMemberships: Record<string, string[]>;
  /** Today in Lithuania, from the server, so the first render matches it. */
  today: string;
}) {
  const router = useRouter();
  const canAssignOthers = currentUserRole === "owner" || currentUserRole === "admin";
  // Owners and admins see every task in the agency, so they can also browse
  // any broker's calendar or a group's combined schedule.
  const canBrowseCalendars = canAssignOthers;

  // A week of seven columns doesn't fit a phone; there the calendar opens
  // on a single day instead, until the broker picks a view themselves.
  const isPhone = useSyncExternalStore(subscribeToPhoneWidth, isPhoneWidth, () => false);
  const [chosenView, setView] = useState<CalendarView | null>(null);
  const view: CalendarView = chosenView ?? (isPhone ? "day" : "week");
  const [anchorDay, setAnchorDay] = useState(today);
  const [miniMonth, setMiniMonth] = useState(() => startOfMonth(today));
  const [lastAnchor, setLastAnchor] = useState(today);
  const [popover, setPopover] = useState<PopoverState | null>(null);
  const [draggingType, setDraggingType] = useState<string | null>(null);
  const [preview, setPreview] = useState<DropPreview | null>(null);
  const [gesture, setGesture] = useState<Gesture | null>(null);
  const [search, setSearch] = useState("");
  const [selectedCalendars, setSelectedCalendars] = useState<string[]>([`user:${currentUserId}`]);
  // Null until mounted: the current minute must not differ between the
  // server's render and the browser's.
  const [nowMinutes, setNowMinutes] = useState<number | null>(null);
  const [nowDay, setNowDay] = useState<string | null>(null);

  // Local copy so a dragged event stays where it was dropped while the
  // server round-trip is in flight, instead of snapping back and jumping.
  const [localTasks, setLocalTasks] = useState(tasks);
  const [syncedTasks, setSyncedTasks] = useState(tasks);
  if (tasks !== syncedTasks) {
    setSyncedTasks(tasks);
    setLocalTasks(tasks);
  }

  // Paging the main view carries the small month along with it.
  if (anchorDay !== lastAnchor) {
    setLastAnchor(anchorDay);
    if (startOfMonth(anchorDay) !== miniMonth) setMiniMonth(startOfMonth(anchorDay));
  }

  useEffect(() => {
    const tick = () => {
      setNowMinutes(zonedMinutesOfDay(new Date()));
      setNowDay(zonedDateString(new Date()));
    };
    tick();
    const timer = setInterval(tick, 60000);
    return () => clearInterval(timer);
  }, []);

  const calendarOptions: CalendarOption[] = [
    { key: `user:${currentUserId}`, label: "Man", memberIds: [currentUserId] },
    ...(canBrowseCalendars
      ? orgMembers.map((m) => ({
          key: `user:${m.id}`,
          label: memberLabel(m.full_name, m.email),
          memberIds: [m.id],
        }))
      : []),
    ...(canBrowseCalendars
      ? groups.map((g) => ({ key: `group:${g.id}`, label: g.name, memberIds: g.memberIds }))
      : []),
  ];

  const groupById = Object.fromEntries(groups.map((g) => [g.id, g]));

  function taskMatchesCalendar(task: LocalTask, key: string) {
    if (key.startsWith("group:")) {
      const id = key.slice("group:".length);
      const memberIds = groupById[id]?.memberIds ?? [];
      return (
        task.assigned_group_id === id ||
        (task.assigned_to?.some((uid) => memberIds.includes(uid)) ?? false)
      );
    }
    const uid = key.slice("user:".length);
    return (
      task.created_by === uid ||
      (task.assigned_to?.includes(uid) ?? false) ||
      Boolean(task.assigned_group_id && groupMemberships[task.assigned_group_id]?.includes(uid))
    );
  }

  const query = search.trim().toLowerCase();
  const visibleTasks = localTasks.filter((task) => {
    if (query && !task.title.toLowerCase().includes(query)) return false;
    return selectedCalendars.some((key) => taskMatchesCalendar(task, key));
  });

  const slots = visibleTasks.map(place);
  const busyDays = new Set(slots.map((s) => s.day));
  const singleUserId = selectedCalendars[0]?.startsWith("user:")
    ? selectedCalendars[0].slice("user:".length)
    : currentUserId;
  const showOwnerDot = selectedCalendars.length > 1;

  const canEditTask = useCallback(
    (task: LocalTask) => task.created_by === currentUserId || canAssignOthers,
    [currentUserId, canAssignOthers],
  );

  // ---------------------------------------------------------------- moving

  // Column elements, so a pointer anywhere on the page can be resolved back
  // to a day and a minute even when the cursor leaves the column it started in.
  const columnRefs = useRef(new Map<string, HTMLDivElement>());
  const registerColumn = useCallback((day: string, el: HTMLDivElement | null) => {
    if (el) columnRefs.current.set(day, el);
    else columnRefs.current.delete(day);
  }, []);

  function pointToSlot(clientX: number, clientY: number) {
    let fallback: { day: string; minutes: number } | null = null;
    for (const [day, el] of columnRefs.current) {
      const rect = el.getBoundingClientRect();
      const minutes = snap(((clientY - rect.top) / HOUR_HEIGHT) * 60);
      if (!fallback) fallback = { day, minutes };
      if (clientX >= rect.left && clientX <= rect.right) return { day, minutes };
    }
    return fallback;
  }

  const gestureRef = useRef<Gesture | null>(null);
  const commitRef = useRef<(g: Gesture) => void>(() => {});

  function beginGesture(g: Gesture) {
    gestureRef.current = g;
    setGesture(g);
  }

  useEffect(() => {
    const onMove = (e: PointerEvent) => {
      const current = gestureRef.current;
      if (!current) return;
      const point = pointToSlot(e.clientX, e.clientY);
      if (!point) return;

      const movedFar =
        Math.abs(e.clientX - current.origin.x) > 4 || Math.abs(e.clientY - current.origin.y) > 4;
      const pos = { x: e.clientX, y: e.clientY };
      let next: Gesture;

      if (current.kind === "create") {
        const from = Math.min(current.anchorMin, point.minutes);
        const to = Math.max(current.anchorMin, point.minutes);
        next = {
          ...current,
          startMin: from,
          endMin: Math.max(to, from + SNAP_MINUTES),
          moved: current.moved || movedFar,
          pos,
        };
      } else if (current.kind === "move") {
        const start = Math.max(
          0,
          Math.min(point.minutes - current.grabOffsetMin, MINUTES_PER_DAY - current.durationMin),
        );
        next = {
          ...current,
          day: point.day,
          startMin: snap(start),
          moved: current.moved || movedFar,
          pos,
        };
      } else {
        next = {
          ...current,
          endMin: Math.max(point.minutes, current.startMin + SNAP_MINUTES),
          moved: current.moved || movedFar,
          pos,
        };
      }

      gestureRef.current = next;
      setGesture(next);
      e.preventDefault();
    };

    const onUp = () => {
      const current = gestureRef.current;
      gestureRef.current = null;
      setGesture(null);
      if (current) commitRef.current(current);
    };

    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerup", onUp);
    window.addEventListener("pointercancel", onUp);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerup", onUp);
      window.removeEventListener("pointercancel", onUp);
    };
    // pointToSlot reads refs only, so the listeners are attached once and
    // the live gesture is read from a ref.
  }, []);

  // Writes a moved or resized event back, keeping the new time on screen
  // while the server catches up.
  function saveTimes(task: LocalTask, day: string, startMin: number, endMin: number | null) {
    const previous = { start_time: task.start_time, end_time: task.end_time };
    const startValue = dateTimeValue(day, startMin);
    const endValue = endMin === null ? null : dateTimeValue(day, endMin);

    setLocalTasks((prev) =>
      prev.map((t) =>
        t.id === task.id
          ? {
              ...t,
              start_time: parseZonedDateTime(startValue).toISOString(),
              end_time: endValue ? parseZonedDateTime(endValue).toISOString() : t.end_time,
            }
          : t,
      ),
    );

    const formData = new FormData();
    formData.set("task_id", task.id);
    formData.set("start_time", startValue);
    // A task with no end keeps none: only fields the form carries are written.
    if (endValue !== null) formData.set("end_time", endValue);

    updateTask(formData).then((result) => {
      if (result?.error) {
        setLocalTasks((prev) => prev.map((t) => (t.id === task.id ? { ...t, ...previous } : t)));
        showToast(result.error, "error");
        return;
      }
      router.refresh();
    });
  }

  function commitGesture(current: Gesture) {
    if (current.kind === "create") {
      const endMin = current.moved
        ? current.endMin
        : Math.min(current.startMin + FALLBACK_DURATION, MINUTES_PER_DAY);
      setPopover({
        mode: "create",
        day: current.day,
        startMinutes: current.startMin,
        endMinutes: endMin,
        pos: clampPopoverPos(current.pos.x + 12, current.pos.y - 40),
      });
      return;
    }

    if (!current.moved) {
      setPopover({
        mode: "edit",
        task: current.task,
        pos: clampPopoverPos(current.pos.x + 12, current.pos.y - 40),
      });
      return;
    }

    if (current.kind === "move") {
      saveTimes(
        current.task,
        current.day,
        current.startMin,
        current.hasEnd ? current.startMin + current.durationMin : null,
      );
      showToast(`Perkelta: ${formatDayLabel(current.day)}, ${formatMinutes(current.startMin)}`);
    } else {
      saveTimes(current.task, current.day, current.startMin, current.endMin);
      showToast(`Trukmė: ${formatMinutes(current.startMin)}–${formatMinutes(current.endMin)}`);
    }
  }

  // Always the current closure, without re-attaching the pointer listeners.
  useEffect(() => {
    commitRef.current = commitGesture;
  });

  // ------------------------------------------------------------- shortcuts

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        e.metaKey ||
        e.ctrlKey ||
        e.altKey ||
        (target &&
          (target.isContentEditable ||
            ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(target.tagName)))
      ) {
        return;
      }

      const key = e.key.toLowerCase();
      if (key === "t") setAnchorDay(today);
      else if (key === "d") setView("day");
      else if (key === "w") setView("week");
      else if (key === "m") setView("month");
      else if (e.key === "ArrowLeft") setView((v) => (goPrev(v ?? defaultView()), v));
      else if (e.key === "ArrowRight") setView((v) => (goNext(v ?? defaultView()), v));
      else return;

      e.preventDefault();
    };

    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [today]);

  function goPrev(currentView = view) {
    setAnchorDay((d) =>
      currentView === "month"
        ? addMonths(startOfMonth(d), -1)
        : shiftDay(d, currentView === "day" ? -1 : -7),
    );
  }

  function goNext(currentView = view) {
    setAnchorDay((d) =>
      currentView === "month"
        ? addMonths(startOfMonth(d), 1)
        : shiftDay(d, currentView === "day" ? 1 : 7),
    );
  }

  // ----------------------------------------------------------------- views

  const weekStart = startOfWeek(anchorDay);
  const weekDays = Array.from({ length: 7 }, (_, i) => shiftDay(weekStart, i));
  const weekEnd = weekDays[6];

  const title =
    view === "day"
      ? `${WEEKDAY_LABELS_LONG[weekdayIndex(anchorDay)]}, ${MONTH_LABELS_GENITIVE[monthOf(anchorDay)]} ${dayOfMonth(anchorDay)} d.`
      : view === "month"
      ? `${MONTH_LABELS[monthOf(anchorDay)]} ${yearOf(anchorDay)}`
      : monthOf(weekStart) === monthOf(weekEnd)
        ? `${MONTH_LABELS[monthOf(weekStart)]} ${yearOf(weekStart)}`
        : `${MONTH_LABELS[monthOf(weekStart)]} – ${MONTH_LABELS[monthOf(weekEnd)]} ${yearOf(weekEnd)}`;

  function openCreateAt(day: string, startMinutes: number, pos: { x: number; y: number }, taskType?: string) {
    setPopover({
      mode: "create",
      day,
      startMinutes,
      endMinutes: Math.min(startMinutes + durationFor(taskType), MINUTES_PER_DAY),
      pos: clampPopoverPos(pos.x + 12, pos.y - 40),
      taskType,
    });
  }

  function handleDropTaskType(type: string, day: string, startMinutes: number, pos: { x: number; y: number }) {
    setDraggingType(null);
    setPreview(null);
    openCreateAt(day, startMinutes, pos, type);
  }

  return (
    <div
      className="flex h-full min-h-0 overflow-hidden rounded-xl border bg-white"
      style={{ borderColor: LINE_STRONG }}
    >
      {/* Sidebar: today, the small month, search and the calendar list —
          the same order Notion Calendar uses. */}
      <aside
        className="hidden w-[228px] shrink-0 flex-col gap-3 overflow-y-auto border-r p-3 lg:flex"
        style={{ borderColor: LINE }}
      >
        <button
          type="button"
          onClick={() => setAnchorDay(today)}
          className="w-full rounded-lg border border-black/10 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          Šiandien
        </button>

        <MiniMonth
          monthAnchor={miniMonth}
          selectedDay={anchorDay}
          today={today}
          busyDays={busyDays}
          highlightWeek={view === "week"}
          onPrev={() => setMiniMonth((m) => addMonths(m, -1))}
          onNext={() => setMiniMonth((m) => addMonths(m, 1))}
          onSelectDay={(day) => setAnchorDay(day)}
        />

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Ieškoti"
          className="w-full rounded-lg border border-black/10 px-2.5 py-1.5 text-xs text-slate-700 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none"
        />

        <div className="space-y-1">
          <p className="px-1 text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
            Kalendoriai
          </p>
          {calendarOptions.map((option) => {
            const color = calendarColor(option.key);
            const checked = selectedCalendars.includes(option.key);
            return (
              <label
                key={option.key}
                className="flex cursor-pointer items-center gap-2 rounded-md px-1 py-1 text-xs text-slate-700 hover:bg-slate-50"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    setSelectedCalendars((prev) =>
                      prev.includes(option.key)
                        ? prev.filter((k) => k !== option.key)
                        : [...prev, option.key],
                    )
                  }
                  className="h-3.5 w-3.5 rounded-sm"
                  style={{ accentColor: color.dot }}
                />
                <span className="truncate">{option.label}</span>
              </label>
            );
          })}
        </div>

        <div className="mt-auto space-y-1.5 border-t pt-3" style={{ borderColor: LINE }}>
          <p className="px-1 text-[10px] font-semibold tracking-wide text-slate-400 uppercase">
            Greitas darbas
          </p>
          <TypeChips
            onDragStateChange={(type) => {
              setDraggingType(type);
              // Dropping outside the grid must not leave the ghost behind.
              if (!type) setPreview(null);
            }}
          />
        </div>
      </aside>

      <div className="flex min-w-0 flex-1 flex-col">
        <header
          className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b px-3 py-2.5"
          style={{ borderColor: LINE }}
        >
          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => goPrev()}
              aria-label="Atgal"
              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              ‹
            </button>
            <button
              type="button"
              onClick={() => goNext()}
              aria-label="Pirmyn"
              className="flex h-7 w-7 items-center justify-center rounded-md text-slate-500 hover:bg-slate-100 hover:text-slate-900"
            >
              ›
            </button>
            <button
              type="button"
              onClick={() => setAnchorDay(today)}
              title="Šiandien (T)"
              className="ml-1 rounded-md border border-black/10 px-2 py-1 text-[11px] font-semibold text-slate-600 hover:bg-slate-50 lg:hidden"
            >
              Šiandien
            </button>
            <h2 className="ml-2 text-[15px] font-semibold text-slate-900">{title}</h2>
          </div>

          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => setView("day")}
              title="Diena (D)"
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                view === "day" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-900"
              }`}
            >
              Diena
            </button>
            <button
              type="button"
              onClick={() => setView("week")}
              title="Savaitė (W)"
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                view === "week" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-900"
              }`}
            >
              Savaitė
            </button>
            <button
              type="button"
              onClick={() => setView("month")}
              title="Mėnuo (M)"
              className={`rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors ${
                view === "month" ? "bg-white text-slate-900 shadow-sm" : "text-slate-500 hover:text-slate-900"
              }`}
            >
              Mėnuo
            </button>
          </div>
        </header>

        {view !== "month" ? (
          <WeekView
            days={view === "day" ? [anchorDay] : weekDays}
            slots={slots}
            today={today}
            nowDay={nowDay}
            nowMinutes={nowMinutes}
            gesture={gesture}
            preview={preview}
            draggingType={draggingType}
            showOwnerDot={showOwnerDot}
            registerColumn={registerColumn}
            canEditTask={canEditTask}
            onBeginGesture={beginGesture}
            onPreview={setPreview}
            onDropTaskType={handleDropTaskType}
            pointToSlot={pointToSlot}
          />
        ) : (
          <MonthView
            monthAnchor={anchorDay}
            slots={slots}
            today={today}
            showOwnerDot={showOwnerDot}
            onSelectDay={(day) => {
              setAnchorDay(day);
              setView(defaultView());
            }}
            onOpenEvent={(task, pos) =>
              setPopover({ mode: "edit", task, pos: clampPopoverPos(pos.x + 12, pos.y - 40) })
            }
            onCreateAt={(day, pos) => openCreateAt(day, DEFAULT_DAY_MINUTES, pos)}
            onDropTaskType={handleDropTaskType}
          />
        )}
      </div>

      {popover && (
        <EventPopover
          popover={popover}
          orgMembers={orgMembers}
          groups={groups}
          clients={clients}
          listings={listings}
          partners={partners}
          currentUserId={currentUserId}
          defaultAssigneeId={singleUserId}
          canAssignOthers={canAssignOthers}
          onClose={() => setPopover(null)}
        />
      )}
    </div>
  );
}

// Draggable chips for the four broker task types — drop one on an hour and
// the task is created at exactly that time.
function TypeChips({ onDragStateChange }: { onDragStateChange: (type: string | null) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5 lg:flex-col">
      {TASK_TYPES.map((t) => {
        const color = eventColor(t.value);
        return (
          <div
            key={t.value}
            draggable
            onDragStart={(e) => {
              e.dataTransfer.setData(TASK_TYPE_DRAG_MIME, t.value);
              e.dataTransfer.effectAllowed = "copy";
              onDragStateChange(t.value);
            }}
            onDragEnd={() => onDragStateChange(null)}
            title="Nutempk į kalendorių — užduotis gaus būtent tą laiką"
            style={{ backgroundColor: color.bg, borderColor: color.border, color: color.text }}
            className="cursor-grab rounded-md border px-2 py-1.5 text-[11px] font-semibold select-none active:cursor-grabbing"
          >
            <span className="mr-1.5 inline-block h-1.5 w-1.5 rounded-full align-middle" style={{ backgroundColor: color.dot }} />
            {t.label}
          </div>
        );
      })}
    </div>
  );
}

function WeekView({
  days,
  slots,
  today,
  nowDay,
  nowMinutes,
  gesture,
  preview,
  draggingType,
  showOwnerDot,
  registerColumn,
  canEditTask,
  onBeginGesture,
  onPreview,
  onDropTaskType,
  pointToSlot,
}: {
  days: string[];
  slots: TaskSlot[];
  today: string;
  nowDay: string | null;
  nowMinutes: number | null;
  gesture: Gesture | null;
  preview: DropPreview | null;
  draggingType: string | null;
  showOwnerDot: boolean;
  registerColumn: (day: string, el: HTMLDivElement | null) => void;
  canEditTask: (task: LocalTask) => boolean;
  onBeginGesture: (g: Gesture) => void;
  onPreview: (preview: DropPreview | null) => void;
  onDropTaskType: (type: string, day: string, startMinutes: number, pos: { x: number; y: number }) => void;
  pointToSlot: (x: number, y: number) => { day: string; minutes: number } | null;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const hours = Array.from({ length: 24 }, (_, i) => i);

  // Open near the working day, the way Notion lands you around "now".
  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = FIRST_VISIBLE_HOUR * HOUR_HEIGHT - 10;
  }, []);

  const dayIndex = new Map(days.map((day, i) => [day, i]));

  // Events that run past midnight get a bar in the all-day strip instead of
  // a block in the hour grid.
  const spanningSlots = slots.filter((s) => s.spanning && dayIndexOverlaps(s, days));
  const timedByDay = new Map<string, TaskSlot[]>();
  for (const day of days) timedByDay.set(day, []);
  for (const slot of slots) {
    if (slot.spanning) continue;
    timedByDay.get(slot.day)?.push(slot);
  }
  const placedByDay = new Map<string, PlacedTask[]>();
  for (const [day, items] of timedByDay) placedByDay.set(day, assignLanes(items));

  function previewFrom(e: React.DragEvent<HTMLDivElement>, day: string): DropPreview {
    const type = draggingType ?? "meeting";
    const rect = e.currentTarget.getBoundingClientRect();
    const startMin = Math.max(
      0,
      Math.min(snap(((e.clientY - rect.top) / HOUR_HEIGHT) * 60), MINUTES_PER_DAY - durationFor(type)),
    );
    return { day, startMin, endMin: startMin + durationFor(type), type };
  }

  const gridTemplate = `${GUTTER_WIDTH}px repeat(${days.length}, minmax(0, 1fr))`;

  return (
    <div ref={scrollRef} className="min-h-0 flex-1 overflow-auto overscroll-contain">
      <div
        className={`grid ${days.length > 3 ? "min-w-[46rem]" : ""}`}
        style={{ gridTemplateColumns: gridTemplate }}
      >
        {/* Day headers, pinned to the top of the single scroll area. */}
        <div
          className="sticky top-0 left-0 z-40 flex items-end justify-center border-b bg-white pb-1.5 text-[10px] font-medium text-slate-400"
          style={{ height: DAY_HEADER_HEIGHT, borderColor: LINE }}
        >
          {zoneLabel()}
        </div>
        {days.map((day) => {
          const isToday = day === today;
          return (
            <div
              key={`head-${day}`}
              className="sticky top-0 z-30 flex flex-col items-center justify-center border-b border-l bg-white"
              style={{ height: DAY_HEADER_HEIGHT, borderColor: LINE }}
            >
              <span
                className={`text-[10px] font-medium tracking-wide uppercase ${
                  isToday ? "text-[#e03e3e]" : "text-slate-400"
                }`}
              >
                {WEEKDAY_LABELS[weekdayIndex(day)]}
              </span>
              <span
                className={`mt-0.5 flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[13px] font-semibold ${
                  isToday ? "bg-[#e03e3e] text-white" : "text-slate-800"
                }`}
              >
                {dayOfMonth(day)}
              </span>
            </div>
          );
        })}

        {/* All-day strip: anything that runs over midnight. */}
        <div
          className="sticky left-0 z-30 border-b bg-white"
          style={{ top: DAY_HEADER_HEIGHT, minHeight: ALL_DAY_MIN_HEIGHT, borderColor: LINE }}
        />
        <div
          className="sticky z-20 border-b bg-white"
          style={{
            top: DAY_HEADER_HEIGHT,
            gridColumn: `2 / span ${days.length}`,
            minHeight: ALL_DAY_MIN_HEIGHT,
            borderColor: LINE,
          }}
        >
          <div
            className="grid gap-y-0.5 p-0.5"
            style={{ gridTemplateColumns: `repeat(${days.length}, minmax(0, 1fr))` }}
          >
            {spanningSlots.map((slot) => {
              const startIndex = Math.max(dayIndex.get(slot.day) ?? 0, 0);
              const rawEnd = dayIndex.has(slot.endDay)
                ? (dayIndex.get(slot.endDay) as number)
                : days.length - 1;
              const span = Math.max(rawEnd - startIndex + 1, 1);
              const color = eventColor(slot.task.task_type);
              return (
                <div
                  key={slot.task.id}
                  style={{
                    gridColumn: `${startIndex + 1} / span ${span}`,
                    backgroundColor: color.bg,
                    borderColor: color.border,
                    color: color.text,
                  }}
                  className="truncate rounded border px-1.5 py-0.5 text-[11px] font-medium"
                  title={slot.task.title}
                >
                  {slot.task.title}
                </div>
              );
            })}
          </div>
        </div>

        {/* Hours down the left. */}
        <div className="sticky left-0 z-20 bg-white" style={{ height: 24 * HOUR_HEIGHT }}>
          {hours.map((hour) => {
            // The current time takes the label's place when they'd collide,
            // the way Notion hides the hour next to "now".
            const hidden =
              hour === 0 ||
              (nowMinutes !== null &&
                nowDay !== null &&
                days.includes(nowDay) &&
                Math.abs(hour * 60 - nowMinutes) < 25);

            return (
              <div key={hour} style={{ height: HOUR_HEIGHT }} className="relative">
                <span className="absolute -top-1.5 right-2 text-[10px] font-medium text-slate-400 tabular-nums">
                  {hidden ? "" : formatMinutes(hour * 60)}
                </span>
              </div>
            );
          })}
          {nowMinutes !== null && nowDay && days.includes(nowDay) && (
            <span
              className="absolute right-1.5 rounded px-1 text-[10px] font-semibold text-white tabular-nums"
              style={{
                top: (nowMinutes / 60) * HOUR_HEIGHT - 8,
                backgroundColor: NOW_COLOR,
              }}
            >
              {formatMinutes(nowMinutes)}
            </span>
          )}
        </div>

        {days.map((day) => {
          const items = placedByDay.get(day) ?? [];
          const dayPreview = preview?.day === day ? preview : null;
          const isToday = day === today;
          const creating = gesture?.kind === "create" && gesture.day === day ? gesture : null;
          const moving =
            gesture && gesture.kind !== "create" && gesture.day === day && gesture.moved
              ? gesture
              : null;

          return (
            <div
              key={`col-${day}`}
              data-day={day}
              ref={(el) => registerColumn(day, el)}
              className={`relative border-l ${isToday ? "bg-[#fdfbfa]" : "bg-white"}`}
              style={{ height: 24 * HOUR_HEIGHT, borderColor: LINE }}
              onPointerDown={(e) => {
                // Only the empty grid starts a new event; blocks handle
                // their own pointer events.
                if (e.button !== 0 || (e.target as HTMLElement).closest("[data-event]")) return;
                const point = pointToSlot(e.clientX, e.clientY);
                if (!point) return;
                onBeginGesture({
                  kind: "create",
                  day,
                  anchorMin: point.minutes,
                  startMin: point.minutes,
                  endMin: point.minutes + SNAP_MINUTES,
                  moved: false,
                  pos: { x: e.clientX, y: e.clientY },
                  origin: { x: e.clientX, y: e.clientY },
                });
              }}
              onDragOver={(e) => {
                if (!e.dataTransfer.types.includes(TASK_TYPE_DRAG_MIME)) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "copy";
                onPreview(previewFrom(e, day));
              }}
              onDragLeave={() => onPreview(null)}
              onDrop={(e) => {
                const type = e.dataTransfer.getData(TASK_TYPE_DRAG_MIME);
                const slot = previewFrom(e, day);
                if (!type) return;
                e.preventDefault();
                onDropTaskType(type, day, slot.startMin, { x: e.clientX, y: e.clientY });
              }}
            >
              {hours.map((hour) => (
                <div
                  key={hour}
                  style={{ height: HOUR_HEIGHT, borderColor: LINE }}
                  className="border-b"
                />
              ))}

              {items.map((item) => {
                const active =
                  gesture && gesture.kind !== "create" && gesture.task.id === item.task.id
                    ? gesture
                    : null;

                // While it is being dragged it follows the cursor as a
                // ghost, which may well be in another column.
                if (active?.kind === "move" && active.moved) return null;

                const endMin = active?.kind === "resize" ? active.endMin : item.endMin;

                return (
                  <EventBlock
                    key={item.task.id}
                    slot={{ ...item, endMin }}
                    lane={item.lane}
                    lanes={item.lanes}
                    editable={canEditTask(item.task)}
                    showOwnerDot={showOwnerDot}
                    onBeginGesture={onBeginGesture}
                    pointToSlot={pointToSlot}
                  />
                );
              })}

              {/* The event being dragged in from another day. */}
              {moving && moving.kind === "move" && (
                <GhostBlock
                  startMin={moving.startMin}
                  endMin={moving.startMin + moving.durationMin}
                  label={moving.task.title}
                  color={eventColor(moving.task.task_type)}
                />
              )}

              {/* Dragging out a new slot. */}
              {creating && (
                <GhostBlock
                  startMin={creating.startMin}
                  endMin={creating.endMin}
                  label="Nauja užduotis"
                  color={eventColor(null)}
                  solid
                />
              )}

              {/* Where a dropped chip will land. */}
              {dayPreview && (
                <GhostBlock
                  startMin={dayPreview.startMin}
                  endMin={dayPreview.endMin}
                  label={TASK_TYPE_LABELS[dayPreview.type] ?? "Užduotis"}
                  color={eventColor(dayPreview.type)}
                  dashed
                />
              )}

              {nowMinutes !== null && nowDay === day && (
                <div
                  className="pointer-events-none absolute inset-x-0 z-20"
                  style={{ top: (nowMinutes / 60) * HOUR_HEIGHT }}
                >
                  <div className="h-px w-full" style={{ backgroundColor: NOW_COLOR }} />
                  <div
                    className="absolute -top-[3px] -left-[3px] h-[7px] w-[7px] rounded-full"
                    style={{ backgroundColor: NOW_COLOR }}
                  />
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function dayIndexOverlaps(slot: TaskSlot, days: string[]) {
  return slot.endDay >= days[0] && slot.day <= days[days.length - 1];
}

function GhostBlock({
  startMin,
  endMin,
  label,
  color,
  dashed,
  solid,
}: {
  startMin: number;
  endMin: number;
  label: string;
  color: { bg: string; border: string; text: string; dot: string };
  dashed?: boolean;
  solid?: boolean;
}) {
  const height = Math.max(((endMin - startMin) / 60) * HOUR_HEIGHT - 2, 20);
  return (
    <div
      style={{
        top: (startMin / 60) * HOUR_HEIGHT,
        height,
        backgroundColor: solid ? "rgba(59, 115, 232, 0.16)" : color.bg,
        borderColor: solid ? "#3b73e8" : color.border,
        color: solid ? "#1b3f7d" : color.text,
        borderStyle: dashed ? "dashed" : "solid",
        borderWidth: dashed || solid ? 2 : 1,
      }}
      className="pointer-events-none absolute inset-x-1 z-30 overflow-hidden rounded-md px-1.5 py-0.5 text-[11px] font-semibold shadow-sm"
    >
      <span className="block truncate">{label}</span>
      <span className="block tabular-nums">
        {formatMinutesShort(startMin)}–{formatMinutesShort(endMin)}
      </span>
    </div>
  );
}

function EventBlock({
  slot,
  lane,
  lanes,
  editable,
  showOwnerDot,
  onBeginGesture,
  pointToSlot,
}: {
  slot: TaskSlot;
  lane: number;
  lanes: number;
  editable: boolean;
  showOwnerDot: boolean;
  onBeginGesture: (g: Gesture) => void;
  pointToSlot: (x: number, y: number) => { day: string; minutes: number } | null;
}) {
  const height = Math.max(((slot.endMin - slot.startMin) / 60) * HOUR_HEIGHT - 2, 18);
  const compact = height < COMPACT_BLOCK_HEIGHT;
  const color = eventColor(slot.task.task_type);
  const ownerColor = calendarColor(slot.colorKey);
  const isDone = slot.task.status === "done";

  return (
    <div
      data-event={slot.task.id}
      onPointerDown={(e) => {
        if (e.button !== 0) return;
        e.stopPropagation();
        const point = pointToSlot(e.clientX, e.clientY);
        if (!point) return;
        const common = {
          task: slot.task,
          day: slot.day,
          moved: false,
          pos: { x: e.clientX, y: e.clientY },
          origin: { x: e.clientX, y: e.clientY },
        };
        // The bottom 8px are the resize handle, as in Notion.
        const rect = e.currentTarget.getBoundingClientRect();
        const onHandle = editable && e.clientY > rect.bottom - 8;

        onBeginGesture(
          onHandle
            ? { kind: "resize", ...common, startMin: slot.startMin, endMin: slot.endMin }
            : {
                kind: "move",
                ...common,
                startMin: slot.startMin,
                durationMin: slot.endMin - slot.startMin,
                grabOffsetMin: editable ? point.minutes - slot.startMin : 0,
                hasEnd: Boolean(slot.task.end_time),
              },
        );
      }}
      title={`${formatMinutesShort(slot.startMin)}–${formatMinutesShort(slot.endMin)} ${slot.task.title}`}
      style={{
        top: (slot.startMin / 60) * HOUR_HEIGHT,
        height,
        left: `calc(${(lane * 100) / lanes}% + 2px)`,
        width: `calc(${100 / lanes}% - 4px)`,
        backgroundColor: color.bg,
        borderColor: color.border,
        color: color.text,
        // A solid bar in the type's colour — the tint alone is hard to read
        // at a glance once the week is full.
        borderLeftColor: color.dot,
        borderLeftWidth: 3,
        opacity: isDone ? 0.55 : 1,
      }}
      className={`absolute z-10 overflow-hidden rounded-md border px-1.5 py-0.5 text-[11px] leading-tight select-none hover:z-20 hover:shadow-sm ${
        editable ? "cursor-grab active:cursor-grabbing" : "cursor-pointer"
      } ${isDone ? "line-through" : ""}`}
    >
      {compact ? (
        <span className="block truncate">
          <span className="font-semibold tabular-nums">{formatMinutesShort(slot.startMin)}</span>{" "}
          {slot.task.title}
        </span>
      ) : (
        <>
          <span className="flex items-center gap-1">
            {showOwnerDot && (
              <span
                className="h-1.5 w-1.5 shrink-0 rounded-full"
                style={{ backgroundColor: ownerColor.dot }}
              />
            )}
            <span className="truncate font-semibold">{slot.task.title}</span>
          </span>
          <span className="block tabular-nums opacity-80">
            {formatMinutesShort(slot.startMin)}–{formatMinutesShort(slot.endMin)}
          </span>
        </>
      )}

      {editable && (
        <span className="absolute inset-x-0 bottom-0 h-2 cursor-ns-resize" aria-hidden />
      )}
    </div>
  );
}

function MonthView({
  monthAnchor,
  slots,
  today,
  showOwnerDot,
  onSelectDay,
  onOpenEvent,
  onCreateAt,
  onDropTaskType,
}: {
  monthAnchor: string;
  slots: TaskSlot[];
  today: string;
  showOwnerDot: boolean;
  onSelectDay: (day: string) => void;
  onOpenEvent: (task: LocalTask, pos: { x: number; y: number }) => void;
  onCreateAt: (day: string, pos: { x: number; y: number }) => void;
  onDropTaskType: (type: string, day: string, startMinutes: number, pos: { x: number; y: number }) => void;
}) {
  const days = monthGridDays(monthAnchor);
  const month = monthOf(monthAnchor);
  const [dragOverDay, setDragOverDay] = useState<string | null>(null);

  const byDay = new Map<string, TaskSlot[]>();
  for (const slot of slots) {
    // A multi-day event shows on each day it covers.
    const length = Math.max(daysBetween(slot.day, slot.endDay), 0);
    for (let i = 0; i <= length; i++) {
      const day = shiftDay(slot.day, i);
      const bucket = byDay.get(day);
      if (bucket) bucket.push(slot);
      else byDay.set(day, [slot]);
    }
  }
  for (const items of byDay.values()) items.sort((a, b) => a.startMin - b.startMin);

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div
        className="grid shrink-0 grid-cols-7 border-b text-center text-[10px] font-medium tracking-wide text-slate-400 uppercase"
        style={{ borderColor: LINE }}
      >
        {WEEKDAY_LABELS.map((label) => (
          <div key={label} className="py-1.5">
            {label}
          </div>
        ))}
      </div>

      <div
        className="grid min-h-0 flex-1 grid-cols-7"
        style={{ gridTemplateRows: "repeat(6, minmax(0, 1fr))" }}
      >
        {days.map((day) => {
          const inMonth = monthOf(day) === month;
          const dayTasks = byDay.get(day) ?? [];
          const visible = dayTasks.slice(0, 3);
          const overflow = dayTasks.length - visible.length;
          const isToday = day === today;

          return (
            <div
              key={day}
              onDoubleClick={(e) => onCreateAt(day, { x: e.clientX, y: e.clientY })}
              onDragOver={(e) => {
                if (!e.dataTransfer.types.includes(TASK_TYPE_DRAG_MIME)) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = "copy";
                setDragOverDay(day);
              }}
              onDragLeave={() => setDragOverDay((cur) => (cur === day ? null : cur))}
              onDrop={(e) => {
                const type = e.dataTransfer.getData(TASK_TYPE_DRAG_MIME);
                setDragOverDay(null);
                if (!type) return;
                e.preventDefault();
                onDropTaskType(type, day, DEFAULT_DAY_MINUTES, { x: e.clientX, y: e.clientY });
              }}
              style={{ borderColor: LINE }}
              className={`group min-h-0 overflow-hidden border-r border-b p-1 ${
                inMonth ? "bg-white" : "bg-slate-50/60"
              } ${dragOverDay === day ? "ring-2 ring-[#3b73e8]/40 ring-inset" : ""}`}
            >
              <div className="flex items-center justify-between">
                <button
                  type="button"
                  onClick={() => onSelectDay(day)}
                  title="Atidaryti savaitę"
                  className={`flex h-5 min-w-5 items-center justify-center rounded-full px-1 text-[11px] font-semibold ${
                    isToday
                      ? "bg-[#e03e3e] text-white"
                      : inMonth
                        ? "text-slate-700 hover:bg-slate-100"
                        : "text-slate-400"
                  }`}
                >
                  {dayOfMonth(day)}
                </button>
                <button
                  type="button"
                  onClick={(e) => onCreateAt(day, { x: e.clientX, y: e.clientY })}
                  aria-label="Nauja užduotis"
                  className="hidden h-5 w-5 items-center justify-center rounded text-slate-400 group-hover:flex hover:bg-slate-100 hover:text-slate-700"
                >
                  +
                </button>
              </div>

              <div className="mt-0.5 space-y-0.5">
                {visible.map((slot) => {
                  const color = eventColor(slot.task.task_type);
                  const ownerDot = calendarColor(slot.colorKey).dot;
                  return (
                    <button
                      key={`${day}-${slot.task.id}`}
                      type="button"
                      onClick={(e) => onOpenEvent(slot.task, { x: e.clientX, y: e.clientY })}
                      title={slot.task.title}
                      style={{ backgroundColor: color.bg, color: color.text }}
                      className={`flex w-full items-center gap-1 rounded px-1 py-0.5 text-left text-[10px] font-medium ${
                        slot.task.status === "done" ? "line-through opacity-60" : ""
                      }`}
                    >
                      <span
                        className="h-1.5 w-1.5 shrink-0 rounded-full"
                        style={{ backgroundColor: showOwnerDot ? ownerDot : color.dot }}
                      />
                      {!slot.spanning && (
                        <span className="shrink-0 tabular-nums opacity-70">
                          {formatMinutesShort(slot.startMin)}
                        </span>
                      )}
                      <span className="truncate">{slot.task.title}</span>
                    </button>
                  );
                })}
                {overflow > 0 && (
                  <button
                    type="button"
                    onClick={() => onSelectDay(day)}
                    className="px-1 text-[10px] font-medium text-slate-400 hover:text-slate-700"
                  >
                    +{overflow} daugiau
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
