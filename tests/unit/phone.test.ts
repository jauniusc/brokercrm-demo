import { describe, expect, it } from "vitest";
import { formatPhone, normalizePhone, phoneKey, phoneSearchTerm, telHref } from "@/lib/phone";

describe("normalizePhone", () => {
  it.each([
    ["8 612 34567", "+37061234567"],
    ["+370 612 34567", "+37061234567"],
    ["861234567", "+37061234567"],
    ["37061234567", "+37061234567"],
    ["0037061234567", "+37061234567"],
    ["61234567", "+37061234567"],
    ["+44 20 7946 0958", "+442079460958"],
  ])("%s → %s", (raw, expected) => {
    expect(normalizePhone(raw)).toBe(expected);
  });

  it("keeps empty values empty and non-numbers as typed", () => {
    expect(normalizePhone("")).toBeNull();
    expect(normalizePhone(null)).toBeNull();
    expect(normalizePhone("skambinti vakare")).toBe("skambinti vakare");
  });
});

describe("phone helpers", () => {
  it("compares numbers by digits of the stored form", () => {
    expect(phoneKey("8 612 34567")).toBe(phoneKey("+370 612 34567"));
  });

  it("turns a typed fragment into the stored digits", () => {
    expect(phoneSearchTerm("8612")).toBe("370612");
    expect(phoneSearchTerm("Jonas")).toBeNull();
    expect(phoneSearchTerm("86")).toBeNull();
  });

  it("formats Lithuanian numbers for reading and leaves others alone", () => {
    expect(formatPhone("+37061234567")).toBe("+370 612 34567");
    expect(formatPhone("+442079460958")).toBe("+442079460958");
    expect(formatPhone(null)).toBe("");
  });

  it("builds tel: links without spaces or letters", () => {
    expect(telHref("+370 612 34567")).toBe("tel:+37061234567");
  });
});
