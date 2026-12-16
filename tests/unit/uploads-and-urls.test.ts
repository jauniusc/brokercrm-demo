import { afterEach, describe, expect, it, vi } from "vitest";
import { assertValidUpload, imageExtension, safeStorageFileName, storageErrorMessage } from "@/lib/upload-validation";
import { isOwnAvatarUrl } from "@/lib/avatar-url";
import { ilikeAnyColumn } from "@/lib/postgrest-search";

const file = (name: string, type: string, size = 1000) =>
  new File([new Uint8Array(size)], name, { type });

describe("upload validation", () => {
  it("accepts allowed types and refuses SVG and oversize files", () => {
    expect(() => assertValidUpload(file("a.jpg", "image/jpeg"), "listing-image")).not.toThrow();
    expect(() => assertValidUpload(file("a.svg", "image/svg+xml"), "listing-image")).toThrow();
    expect(() => assertValidUpload(file("a.png", "image/png", 6 * 1024 * 1024), "avatar")).toThrow();
  });

  it("takes the stored extension from the type, not the name", () => {
    expect(imageExtension(file("evil.html", "image/png"))).toBe("png");
  });

  it("keeps file names safe and readable", () => {
    expect(safeStorageFileName("Sutartis šįmet (galutinė).pdf")).toBe("Sutartis_simet__galutine_.pdf");
    expect(safeStorageFileName("../../etc/passwd")).not.toContain("/");
    const long = safeStorageFileName(`${"a".repeat(300)}.docx`);
    expect(long.length).toBeLessThanOrEqual(120);
    expect(long.endsWith(".docx")).toBe(true);
  });

  it("explains Storage refusals in Lithuanian", () => {
    expect(storageErrorMessage("The object exceeded the maximum allowed size")).toMatch(/per didelis/);
    expect(storageErrorMessage("mime type image/svg+xml is not supported")).toMatch(/tipo/);
  });
});

describe("isOwnAvatarUrl", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("only accepts the user's own folder on the project's own Storage", () => {
    vi.stubEnv("NEXT_PUBLIC_SUPABASE_URL", "https://abc.supabase.co");
    const own = "https://abc.supabase.co/storage/v1/object/public/avatars/u1/avatar-1.jpg";
    expect(isOwnAvatarUrl(own, "u1")).toBe(true);
    expect(isOwnAvatarUrl(own, "u2")).toBe(false);
    expect(isOwnAvatarUrl("https://evil.example/storage/v1/object/public/avatars/u1/x.jpg", "u1")).toBe(false);
    expect(isOwnAvatarUrl("javascript:alert(1)", "u1")).toBe(false);
  });
});

describe("ilikeAnyColumn", () => {
  it("quotes the term so commas and parentheses can't break the filter", () => {
    expect(ilikeAnyColumn(["title", "address"], 'Gedimino pr. 9, Vilnius (centras) "x"')).toBe(
      'title.ilike."%Gedimino pr. 9, Vilnius (centras) \\"x\\"%",address.ilike."%Gedimino pr. 9, Vilnius (centras) \\"x\\"%"',
    );
  });
});
