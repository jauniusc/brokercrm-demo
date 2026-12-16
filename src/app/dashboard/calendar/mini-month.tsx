"use client";

import {
  MONTH_LABELS,
  WEEKDAY_LABELS,
  dayOfMonth,
  monthGridDays,
  monthOf,
  startOfWeek,
  yearOf,
} from "./calendar-date-utils";

// The small month in the sidebar, exactly as Notion Calendar uses it: it
// shows where you are, marks the days that have something on them, and
// jumps the main view when you click a day.
export function MiniMonth({
  monthAnchor,
  selectedDay,
  today,
  busyDays,
  highlightWeek,
  onPrev,
  onNext,
  onSelectDay,
}: {
  monthAnchor: string;
  selectedDay: string;
  today: string;
  busyDays: Set<string>;
  /** Week view shades the whole week; the month view only marks the day. */
  highlightWeek: boolean;
  onPrev: () => void;
  onNext: () => void;
  onSelectDay: (day: string) => void;
}) {
  const days = monthGridDays(monthAnchor);
  const month = monthOf(monthAnchor);
  const selectedWeekStart = startOfWeek(selectedDay);

  return (
    <div className="select-none">
      <div className="mb-1.5 flex items-center justify-between">
        <p className="text-xs font-semibold text-slate-800">
          {MONTH_LABELS[month]} {yearOf(monthAnchor)}
        </p>
        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={onPrev}
            aria-label="Ankstesnis mėnuo"
            className="flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            ‹
          </button>
          <button
            type="button"
            onClick={onNext}
            aria-label="Kitas mėnuo"
            className="flex h-5 w-5 items-center justify-center rounded text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            ›
          </button>
        </div>
      </div>

      <div className="grid grid-cols-7 gap-y-0.5 text-center">
        {WEEKDAY_LABELS.map((label) => (
          <div key={label} className="pb-1 text-[9px] font-medium text-slate-400 uppercase">
            {label.slice(0, 1)}
          </div>
        ))}

        {days.map((day) => {
          const inMonth = monthOf(day) === month;
          const isToday = day === today;
          const inSelectedWeek = highlightWeek && startOfWeek(day) === selectedWeekStart;
          const isSelected = !highlightWeek && day === selectedDay;

          return (
            <button
              key={day}
              type="button"
              onClick={() => onSelectDay(day)}
              className={`relative flex h-6 items-center justify-center text-[11px] transition-colors ${
                inSelectedWeek ? "bg-slate-100" : ""
              } ${inMonth ? "text-slate-700" : "text-slate-300"} hover:bg-slate-200/70`}
            >
              <span
                className={`flex h-5 w-5 items-center justify-center rounded-full ${
                  isToday
                    ? "bg-[#e03e3e] font-semibold text-white"
                    : isSelected
                      ? "bg-slate-900 font-semibold text-white"
                      : ""
                }`}
              >
                {dayOfMonth(day)}
              </span>
              {busyDays.has(day) && !isToday && !isSelected && (
                <span className="absolute bottom-0 h-1 w-1 rounded-full bg-slate-400" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
