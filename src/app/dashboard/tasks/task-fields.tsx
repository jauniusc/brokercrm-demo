"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import {
  PRIORITY_COLORS,
  REMINDER_OPTIONS,
  TASK_PRIORITIES,
  TASK_STATUSES,
  TASK_TYPES,
  TASK_TYPE_BADGE_CLASSES,
} from "./task-constants";

const pad = (n: number) => String(n).padStart(2, "0");

/** Every quarter hour of the day — the list the time dropdown offers. */
const TIME_OPTIONS = Array.from({ length: 24 * 4 }, (_, i) => `${pad(Math.floor(i / 4))}:${pad((i % 4) * 15)}`);

export function minutesOf(value: string) {
  const [h, m] = value.split(":").map(Number);
  return (h || 0) * 60 + (m || 0);
}

export function timeOf(minutes: number) {
  const clamped = ((minutes % 1440) + 1440) % 1440;
  return `${pad(Math.floor(clamped / 60))}:${pad(clamped % 60)}`;
}

/**
 * Anything a person might type into a time box: "9" → 09:00, "930" or
 * "9.30" → 09:30, "9:5" → 09:05. Returns null when it can't be read, and
 * the box keeps its previous value.
 */
export function parseTimeInput(raw: string): string | null {
  const text = raw.trim();
  if (!text) return null;

  const match = text.match(/^(\d{1,2})\s*[:.\s]?\s*(\d{1,2})?$/);
  if (match) {
    const hours = Number(match[1]);
    const minutes = match[2] === undefined ? 0 : Number(match[2]);
    if (hours > 23 || minutes > 59) return null;
    return `${pad(hours)}:${pad(minutes)}`;
  }

  const digits = text.replace(/\D/g, "");
  if (digits.length === 3 || digits.length === 4) {
    const hours = Number(digits.slice(0, digits.length - 2));
    const minutes = Number(digits.slice(-2));
    if (hours > 23 || minutes > 59) return null;
    return `${pad(hours)}:${pad(minutes)}`;
  }

  return null;
}

export function formatDuration(minutes: number) {
  if (minutes <= 0) return "";
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (hours === 0) return `${rest} minučių`;
  if (rest === 0) return hours === 1 ? "1 valanda" : `${hours} val.`;
  return `${hours} val. ${rest} min.`;
}

/**
 * A time box: type any time by hand, or pick one from the quarter-hour
 * list. Quarter hours are what a viewing or a call is actually booked on;
 * anything else is still one keystroke away.
 */
function TimeBox({
  value,
  onChange,
  label,
}: {
  value: string;
  onChange: (value: string) => void;
  label: string;
}) {
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState(value);
  // The box follows the value when it changes from outside (moving the
  // start time drags the end along), without an effect round-trip.
  const [lastValue, setLastValue] = useState(value);
  const boxRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  if (value !== lastValue) {
    setLastValue(value);
    setDraft(value);
  }

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [open]);

  // Open on the time that's already set, not at midnight.
  useEffect(() => {
    if (!open) return;
    const selected = listRef.current?.querySelector("[data-selected='true']");
    selected?.scrollIntoView({ block: "center" });
  }, [open]);

  function commit(raw: string) {
    const parsed = parseTimeInput(raw);
    if (parsed) onChange(parsed);
    else setDraft(value);
  }

  return (
    <div ref={boxRef} className="relative">
      <input
        type="text"
        inputMode="numeric"
        aria-label={label}
        value={draft}
        onChange={(e) => setDraft(e.target.value)}
        onFocus={() => setOpen(true)}
        onBlur={(e) => commit(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            commit(draft);
            setOpen(false);
          }
          if (e.key === "Escape") {
            setDraft(value);
            setOpen(false);
          }
        }}
        className="w-[72px] rounded-lg border border-navy-900/15 bg-white px-2 py-1.5 text-center text-sm font-medium text-navy-950 tabular-nums focus:border-navy-500 focus:ring-2 focus:ring-navy-500/15 focus:outline-none"
      />

      {open && (
        <div
          ref={listRef}
          className="absolute top-full left-0 z-50 mt-1 max-h-56 w-[104px] overflow-y-auto rounded-xl border border-navy-900/10 bg-white py-1 shadow-xl"
        >
          {TIME_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              data-selected={option === value}
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(option);
                setOpen(false);
              }}
              className={`block w-full px-3 py-1.5 text-left text-sm tabular-nums ${
                option === value
                  ? "bg-navy-900 font-semibold text-white"
                  : "text-navy-950/80 hover:bg-navy-50"
              }`}
            >
              {option}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/**
 * Date, start and end time, how long that is, and when to be reminded —
 * the whole "when" of a task in one block. Submits the two
 * `datetime-local`-shaped values the server already understands.
 */
export function DateTimeFields({
  defaultStart,
  defaultEnd,
  defaultReminder,
  compact,
}: {
  /** "YYYY-MM-DDTHH:MM" in Lithuanian wall-clock time. */
  defaultStart: string;
  defaultEnd: string;
  defaultReminder: number | null;
  compact?: boolean;
}) {
  const [date, setDate] = useState(() => defaultStart.slice(0, 10));
  const [start, setStart] = useState(() => defaultStart.slice(11, 16) || "09:00");
  const [end, setEnd] = useState(() => defaultEnd.slice(11, 16) || timeOf(minutesOf(defaultStart.slice(11, 16) || "09:00") + 60));
  // A task that ends on another day keeps its own end date; otherwise the
  // end simply rides along with the start.
  const [endDate, setEndDate] = useState(() => (defaultEnd ? defaultEnd.slice(0, 10) : ""));
  const [reminder, setReminder] = useState(defaultReminder === null ? "" : String(defaultReminder));

  const sameDay = !endDate || endDate === date;
  const duration = sameDay ? minutesOf(end) - minutesOf(start) : 0;

  function changeStart(next: string) {
    // Keep the length of the task when its start moves, the way every
    // calendar does.
    if (sameDay) {
      const kept = Math.max(minutesOf(end) - minutesOf(start), 15);
      setEnd(timeOf(Math.min(minutesOf(next) + kept, 23 * 60 + 45)));
    }
    setStart(next);
  }

  function changeEnd(next: string) {
    setEnd(sameDay && minutesOf(next) <= minutesOf(start) ? timeOf(minutesOf(start) + 15) : next);
  }

  return (
    <div className="space-y-3">
      <input type="hidden" name="start_time" value={`${date}T${start}`} />
      <input type="hidden" name="end_time" value={`${sameDay ? date : endDate}T${end}`} />
      <input type="hidden" name="reminder_minutes" value={reminder} />

      <div className={`grid gap-3 ${compact ? "grid-cols-1" : "sm:grid-cols-[minmax(0,1fr)_auto]"}`}>
        <div>
          <label className="field-label">Data</label>
          <input
            type="date"
            value={date}
            onChange={(e) => setDate(e.target.value)}
            required
            aria-label="Data"
            className="field-input"
          />
        </div>

        <div>
          <label className="field-label">Laikas</label>
          <div className="flex items-center gap-1.5">
            <TimeBox value={start} onChange={changeStart} label="Pradžios laikas" />
            <span className="text-navy-950/40">–</span>
            <TimeBox value={end} onChange={changeEnd} label="Pabaigos laikas" />
            {duration > 0 && (
              <span className="ml-1 text-xs whitespace-nowrap text-navy-950/45">
                {formatDuration(duration)}
              </span>
            )}
          </div>
        </div>
      </div>

      {sameDay ? (
        <button
          type="button"
          onClick={() => setEndDate(date)}
          className="text-xs font-medium text-navy-950/45 hover:text-navy-950 hover:underline"
        >
          + Baigiasi kitą dieną
        </button>
      ) : (
        <div className="flex items-end gap-2">
          <div className="flex-1">
            <label className="field-label">Pabaigos data</label>
            <input
              type="date"
              value={endDate}
              min={date}
              onChange={(e) => setEndDate(e.target.value)}
              aria-label="Pabaigos data"
              className="field-input"
            />
          </div>
          <button
            type="button"
            onClick={() => setEndDate("")}
            className="pb-2.5 text-xs font-medium text-navy-950/45 hover:text-navy-950 hover:underline"
          >
            Ta pati diena
          </button>
        </div>
      )}

      <div>
        <label className="field-label">Priminimas</label>
        <div className="flex flex-wrap gap-1.5">
          {REMINDER_OPTIONS.map((option) => (
            <button
              key={option.value}
              type="button"
              onClick={() => setReminder(option.value)}
              className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition-colors ${
                reminder === option.value
                  ? "bg-navy-900 text-white"
                  : "bg-navy-50 text-navy-950/60 hover:bg-navy-100"
              }`}
            >
              {option.value === "" ? option.label : `🔔 ${option.label}`}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}

/**
 * Priority, in its own colours. A plain <select> can't show them, so this
 * is a small listbox: same three options, each with the dot the list and
 * the badges use.
 */
export function PrioritySelect({
  name = "priority",
  defaultValue = "medium",
  onChange,
}: {
  name?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
}) {
  const [value, setValue] = useState(defaultValue);
  const [open, setOpen] = useState(false);
  const boxRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false);
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [open]);

  const current = TASK_PRIORITIES.find((p) => p.value === value) ?? TASK_PRIORITIES[1];
  const color = PRIORITY_COLORS[current.value];

  return (
    <div ref={boxRef} className="relative">
      <input type="hidden" name={name} value={value} />
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        aria-haspopup="listbox"
        aria-expanded={open}
        style={{ backgroundColor: color.bg, borderColor: color.border, color: color.text }}
        className="flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2.5 text-sm font-semibold shadow-sm transition"
      >
        <span className="flex items-center gap-2">
          <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color.dot }} />
          {current.label}
        </span>
        <span className="text-xs opacity-60">{open ? "▲" : "▼"}</span>
      </button>

      {open && (
        <div
          role="listbox"
          className="absolute top-full left-0 z-50 mt-1 w-full overflow-hidden rounded-xl border border-navy-900/10 bg-white py-1 shadow-xl"
        >
          {TASK_PRIORITIES.map((option) => {
            const optionColor = PRIORITY_COLORS[option.value];
            const selected = option.value === value;
            return (
              <button
                key={option.value}
                type="button"
                role="option"
                aria-selected={selected}
                onClick={() => {
                  setValue(option.value);
                  setOpen(false);
                  onChange?.(option.value);
                }}
                className={`flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm ${
                  selected ? "bg-navy-50 font-semibold text-navy-950" : "text-navy-950/80 hover:bg-navy-50/70"
                }`}
              >
                <span className="flex items-center gap-2">
                  <span
                    className="h-2.5 w-2.5 rounded-full"
                    style={{ backgroundColor: optionColor.dot }}
                  />
                  {option.label}
                </span>
                {selected && <span className="text-navy-950">✓</span>}
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Done / not done — the only two states a task has. */
export function StatusToggle({ name = "status", defaultValue = "todo" }: { name?: string; defaultValue?: string }) {
  const [value, setValue] = useState(defaultValue === "done" ? "done" : "todo");

  return (
    <div className="flex gap-1 rounded-xl bg-navy-50 p-1">
      <input type="hidden" name={name} value={value} />
      {TASK_STATUSES.map((status) => (
        <button
          key={status.value}
          type="button"
          onClick={() => setValue(status.value)}
          className={`flex-1 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
            value === status.value
              ? status.value === "done"
                ? "bg-emerald-500 text-white"
                : "bg-white text-navy-950 shadow-sm"
              : "text-navy-950/55 hover:text-navy-950"
          }`}
        >
          {status.value === "done" ? "✓ " : ""}
          {status.label}
        </button>
      ))}
    </div>
  );
}

/**
 * The kind of work, as one row of chips instead of a dropdown: a broker
 * picks "Skambutis" and the rest of the form (title suggestion, colour,
 * default length) follows from it.
 */
export function TypePicker({
  name = "task_type",
  defaultValue = "",
  onChange,
}: {
  name?: string;
  defaultValue?: string | null;
  onChange?: (value: string) => void;
}) {
  const [value, setValue] = useState(defaultValue ?? "");

  return (
    <div className="flex flex-wrap gap-1.5">
      <input type="hidden" name={name} value={value} />
      {TASK_TYPES.map((type) => {
        const active = value === type.value;
        return (
          <button
            key={type.value}
            type="button"
            onClick={() => {
              const next = active ? "" : type.value;
              setValue(next);
              onChange?.(next);
            }}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition ${
              active
                ? `${TASK_TYPE_BADGE_CLASSES[type.value]} ring-2 ring-navy-900/20`
                : "bg-navy-50 text-navy-950/55 hover:bg-navy-100"
            }`}
          >
            {type.label}
          </button>
        );
      })}
    </div>
  );
}

/** A person's photo, or their initials when there is none: "AG". */
export function ContactInitials({
  name,
  photoUrl,
  size = 24,
}: {
  name: string;
  photoUrl?: string | null;
  size?: number;
}) {
  const initials = useMemo(() => {
    const parts = name.trim().split(/\s+/).filter(Boolean);
    if (parts.length === 0) return "?";
    return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase();
  }, [name]);

  if (photoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- small remote thumbnail, not worth next/image's remote-pattern config
      <img
        src={photoUrl}
        alt={name}
        loading="lazy"
        decoding="async"
        className="shrink-0 rounded-full object-cover ring-1 ring-navy-900/10"
        style={{ width: size, height: size }}
      />
    );
  }

  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-full bg-navy-100 font-semibold text-navy-700"
      style={{ width: size, height: size, fontSize: size * 0.4 }}
    >
      {initials}
    </span>
  );
}
