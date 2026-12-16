import { describe, expect, it } from "vitest";
import {
  addDays,
  nextZonedHour,
  parseZonedDateTime,
  shiftZonedDateTime,
  startOfZonedDay,
  zonedDateString,
  zonedDateTimeLocalValue,
} from "@/lib/time-zone";

describe("Lithuanian wall-clock time", () => {
  it("reads a datetime-local value as Vilnius time (summer, UTC+3)", () => {
    expect(parseZonedDateTime("2026-07-10T10:00").toISOString()).toBe("2026-07-10T07:00:00.000Z");
  });

  it("reads a datetime-local value as Vilnius time (winter, UTC+2)", () => {
    expect(parseZonedDateTime("2026-01-10T10:00").toISOString()).toBe("2026-01-10T08:00:00.000Z");
  });

  it("keeps an explicit offset as given", () => {
    expect(parseZonedDateTime("2026-07-10T10:00Z").toISOString()).toBe("2026-07-10T10:00:00.000Z");
  });

  it("round-trips through the form value", () => {
    const instant = parseZonedDateTime("2026-03-29T15:30");
    expect(zonedDateTimeLocalValue(instant)).toBe("2026-03-29T15:30");
  });

  it("knows the Lithuanian date just after midnight, when UTC is still yesterday", () => {
    expect(zonedDateString(new Date("2026-05-31T22:30:00Z"))).toBe("2026-06-01");
  });

  it("starts a day at Vilnius midnight", () => {
    expect(startOfZonedDay("2026-06-01").toISOString()).toBe("2026-05-31T21:00:00.000Z");
  });

  it("adds calendar days across a month end", () => {
    expect(addDays("2026-01-31", 1)).toBe("2026-02-01");
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("moves the 31st to the last day of a shorter month", () => {
    const jan31 = parseZonedDateTime("2026-01-31T09:00");
    expect(zonedDateTimeLocalValue(shiftZonedDateTime(jan31, { months: 1 }))).toBe("2026-02-28T09:00");
  });

  it("keeps the wall-clock hour across the DST change", () => {
    const before = parseZonedDateTime("2026-03-28T10:00");
    expect(zonedDateTimeLocalValue(shiftZonedDateTime(before, { days: 1 }))).toBe("2026-03-29T10:00");
  });

  it("rounds a new task up to the next whole hour", () => {
    const at = parseZonedDateTime("2026-07-10T10:20");
    expect(zonedDateTimeLocalValue(nextZonedHour(at))).toBe("2026-07-10T11:00");
  });
});
