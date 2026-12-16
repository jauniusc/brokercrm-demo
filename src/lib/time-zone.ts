// The brokerage works on Lithuanian time, but server code runs in whatever
// zone the host uses (UTC on Vercel). Anything that means "today", "this
// month" or a wall-clock time has to be computed in this zone explicitly —
// otherwise a 10:00 viewing is stored as 10:00 UTC and shows up at 13:00.
export const APP_TIME_ZONE = "Europe/Vilnius";

const pad = (n: number) => String(n).padStart(2, "0");

function zonedParts(date: Date) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: APP_TIME_ZONE,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(date);

  const get = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((p) => p.type === type)?.value);

  return {
    year: get("year"),
    month: get("month"),
    day: get("day"),
    hour: get("hour"),
    minute: get("minute"),
    second: get("second"),
  };
}

// How far APP_TIME_ZONE is ahead of UTC at a given instant (+2h or +3h).
function zoneOffsetMs(date: Date) {
  const p = zonedParts(date);
  const wholeSeconds = Math.floor(date.getTime() / 1000) * 1000;
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - wholeSeconds;
}

// Turns wall-clock components in APP_TIME_ZONE into a real instant. The
// offset is re-read at the first guess so a DST switch between the naive
// UTC guess and the actual moment still lands on the right hour.
function zonedComponentsToDate(year: number, month: number, day: number, hour = 0, minute = 0) {
  const naive = Date.UTC(year, month - 1, day, hour, minute);
  const firstGuess = naive - zoneOffsetMs(new Date(naive));
  return new Date(naive - zoneOffsetMs(new Date(firstGuess)));
}

/** Calendar date (YYYY-MM-DD) of an instant, as seen in Lithuania. */
export function zonedDateString(date: Date = new Date()) {
  const p = zonedParts(date);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}`;
}

/** Minutes since midnight of an instant, as seen in Lithuania. */
export function zonedMinutesOfDay(date: Date) {
  const p = zonedParts(date);
  return p.hour * 60 + p.minute;
}

/** The instant a Lithuanian calendar day (YYYY-MM-DD) begins. */
export function startOfZonedDay(dateString: string) {
  const [year, month, day] = dateString.split("-").map(Number);
  return zonedComponentsToDate(year, month, day);
}

/** Shifts a YYYY-MM-DD string by whole calendar days. */
export function addDays(dateString: string, days: number) {
  const [year, month, day] = dateString.split("-").map(Number);
  return new Date(Date.UTC(year, month - 1, day + days)).toISOString().slice(0, 10);
}

/**
 * Parses a form value into an instant. A value with an explicit offset or
 * "Z" is taken as-is; a bare `<input type="datetime-local">` value
 * ("2026-09-10T10:00") is read as Lithuanian wall-clock time.
 */
export function parseZonedDateTime(value: string) {
  const trimmed = value.trim();
  if (/[zZ]$|[+-]\d{2}:?\d{2}$/.test(trimmed)) return new Date(trimmed);

  const match = trimmed.match(/^(\d{4})-(\d{2})-(\d{2})(?:[T ](\d{2}):(\d{2}))?/);
  if (!match) return new Date(Number.NaN);

  const [, year, month, day, hour = "0", minute = "0"] = match;
  return zonedComponentsToDate(Number(year), Number(month), Number(day), Number(hour), Number(minute));
}

/**
 * Moves an instant by whole days or months in Lithuanian wall-clock time:
 * 10:00 stays 10:00 across a DST change, and the 31st lands on the last day
 * of a shorter month instead of spilling into the next one.
 */
export function shiftZonedDateTime(date: Date, { days = 0, months = 0 }: { days?: number; months?: number }) {
  const p = zonedParts(date);
  const monthIndex = p.month - 1 + months;
  const year = p.year + Math.floor(monthIndex / 12);
  const month = ((monthIndex % 12) + 12) % 12;
  const lastDayOfMonth = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const target = new Date(Date.UTC(year, month, Math.min(p.day, lastDayOfMonth) + days));

  return zonedComponentsToDate(
    target.getUTCFullYear(),
    target.getUTCMonth() + 1,
    target.getUTCDate(),
    p.hour,
    p.minute,
  );
}

/** The same Lithuanian wall-clock time as `date`, on another calendar day (YYYY-MM-DD). */
export function atZonedDay(date: Date, dayString: string) {
  const p = zonedParts(date);
  const [year, month, day] = dayString.split("-").map(Number);
  return zonedComponentsToDate(year, month, day, p.hour, p.minute);
}

/**
 * An instant as an `<input type="datetime-local">` value ("2026-09-10T10:00")
 * in Lithuanian wall-clock time — the counterpart of parseZonedDateTime, so a
 * form opened on a laptop set to another zone still shows the stored time.
 */
export function zonedDateTimeLocalValue(date: Date) {
  const p = zonedParts(date);
  return `${p.year}-${pad(p.month)}-${pad(p.day)}T${pad(p.hour)}:${pad(p.minute)}`;
}

/** The next whole hour in Lithuanian time — the default start for a new task. */
export function nextZonedHour(now: Date = new Date()) {
  const p = zonedParts(now);
  return zonedComponentsToDate(p.year, p.month, p.day, p.hour + 1, 0);
}

export function formatZonedDateTime(value: string | Date, options: Intl.DateTimeFormatOptions = {}) {
  return new Date(value).toLocaleString("lt-LT", { timeZone: APP_TIME_ZONE, ...options });
}

export function formatZonedDate(value: string | Date) {
  return new Date(value).toLocaleDateString("lt-LT", { timeZone: APP_TIME_ZONE });
}
