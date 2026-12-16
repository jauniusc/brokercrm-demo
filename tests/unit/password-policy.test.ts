import { describe, expect, it } from "vitest";
import { authPasswordErrorMessage, passwordProblem } from "@/lib/password-policy";

describe("passwordProblem", () => {
  it("accepts a reasonable password", () => {
    expect(passwordProblem("Vasara2026", "jonas@agentura.lt")).toBeNull();
  });

  it("rejects short, letter-only, digit-only and common passwords", () => {
    expect(passwordProblem("a1b2")).toMatch(/bent 8/);
    expect(passwordProblem("slaptazodis")).toMatch(/raidžių, ir skaičių/);
    expect(passwordProblem("1234567890")).toMatch(/raidžių, ir skaičių/);
    expect(passwordProblem("password1")).toMatch(/paplitęs/);
  });

  it("rejects a password built from the e-mail name", () => {
    expect(passwordProblem("jonaitis2026", "jonaitis@agentura.lt")).toMatch(/el. pašto/);
  });

  it("counts Lithuanian letters as letters", () => {
    expect(passwordProblem("žąsiukas7")).toBeNull();
  });
});

describe("authPasswordErrorMessage", () => {
  it("translates Supabase Auth messages", () => {
    expect(authPasswordErrorMessage("New password should be different from the old password.")).toMatch(
      /skirtis/,
    );
    expect(authPasswordErrorMessage("Something unexpected")).toMatch(/Nepavyko/);
  });
});
