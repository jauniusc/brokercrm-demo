// Date helpers for the calendar. Everything here works on Lithuanian
// calendar days as plain "YYYY-MM-DD" strings rather than Date objects: the
// grid has to line up with the brokerage's own day, not with the time zone of
// the laptop it's opened on.

import { APP_TIME_ZONE } from "@/lib/time-zone";

const pad = (n: number) => String(n).padStart(2, "0");

export const WEEKDAY_LABELS = ["Pr", "An", "Tr", "Kt", "Pn", "Št", "Sk"];

export const WEEKDAY_LABELS_LONG = [
  "Pirmadienis", "Antradienis", "Trečiadienis", "Ketvirtadienis",
  "Penktadienis", "Šeštadienis", "Sekmadienis",
];

export const MONTH_LABELS = [
  "Sausis", "Vasaris", "Kovas", "Balandis", "Gegužė", "Birželis",
  "Liepa", "Rugpjūtis", "Rugsėjis", "Spalis", "Lapkritis", "Gruodis",
];

export const MONTH_LABELS_GENITIVE = [
  "sausio", "vasario", "kovo", "balandžio", "gegužės", "birželio",
  "liepos", "rugpjūčio", "rugsėjo", "spalio", "lapkričio", "gruodžio",
];

/** 0 = Monday … 6 = Sunday. */
export function weekdayIndex(day: string) {
  const [year, month, date] = day.split("-").map(Number);
  return (new Date(Date.UTC(year, month - 1, date)).getUTCDay() + 6) % 7;
}

export function startOfWeek(day: string) {
  return shiftDay(day, -weekdayIndex(day));
}

export function shiftDay(day: string, days: number) {
  const [year, month, date] = day.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, date + days)).toISOString().slice(0, 10);
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string) {
  return Math.round((Date.parse(`${to}T00:00:00Z`) - Date.parse(`${from}T00:00:00Z`)) / 86400000);
}

export function startOfMonth(day: string) {
  return `${day.slice(0, 7)}-01`;
}

export function addMonths(day: string, months: number) {
  const [year, month] = day.split("-").map(Number);
  const index = year * 12 + (month - 1) + months;
  return `${Math.floor(index / 12)}-${pad((index % 12) + 1)}-01`;
}

/** The 42 days of a month grid, starting on the Monday of the first week. */
export function monthGridDays(monthAnchor: string) {
  const gridStart = startOfWeek(startOfMonth(monthAnchor));
  return Array.from({ length: 42 }, (_, i) => shiftDay(gridStart, i));
}

export const dayOfMonth = (day: string) => Number(day.slice(8, 10));
export const monthOf = (day: string) => Number(day.slice(5, 7)) - 1;
export const yearOf = (day: string) => Number(day.slice(0, 4));

/** "14:30" from minutes since midnight. */
export function formatMinutes(minutes: number) {
  const clamped = Math.max(0, Math.min(minutes, 24 * 60 - 1));
  return `${pad(Math.floor(clamped / 60))}:${pad(clamped % 60)}`;
}

/** "14:30" without a leading zero on the hour, the way Notion writes it. */
export function formatMinutesShort(minutes: number) {
  const clamped = Math.max(0, Math.min(minutes, 24 * 60 - 1));
  return `${Math.floor(clamped / 60)}:${pad(clamped % 60)}`;
}

/** "26 rugsėjo" */
export function formatDayLabel(day: string) {
  return `${dayOfMonth(day)} ${MONTH_LABELS_GENITIVE[monthOf(day)]}`;
}

/**
 * A `<input type="datetime-local">` value for a Lithuanian wall-clock moment.
 * The server reads these as Lithuanian time, so no conversion is involved —
 * which is exactly why the calendar keeps days as strings.
 */
export function dateTimeValue(day: string, minutes: number) {
  const overflowDays = Math.floor(minutes / (24 * 60));
  return `${shiftDay(day, overflowDays)}T${formatMinutes(minutes - overflowDays * 24 * 60)}`;
}

/** "GMT+3" — shown above the hour column, as in Notion. */
export function zoneLabel(at: Date = new Date()) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: APP_TIME_ZONE,
    timeZoneName: "shortOffset",
  }).formatToParts(at);
  return parts.find((p) => p.type === "timeZoneName")?.value ?? "";
}
