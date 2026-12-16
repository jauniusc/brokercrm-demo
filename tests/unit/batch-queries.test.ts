import { describe, expect, it } from "vitest";
import { selectAllPages, selectInChunks } from "@/lib/supabase/batch-queries";

describe("selectInChunks", () => {
  it("splits long id lists and joins the rows", async () => {
    const ids = Array.from({ length: 401 }, (_, i) => `id-${i}`);
    const seen: number[] = [];
    const { data } = await selectInChunks(ids, async (chunk) => {
      seen.push(chunk.length);
      return { data: chunk.map((id) => ({ id })), error: null };
    });
    expect(seen.every((n) => n <= 150)).toBe(true);
    expect(data).toHaveLength(401);
  });

  it("does nothing for an empty list", async () => {
    let called = false;
    const { data } = await selectInChunks([], async () => {
      called = true;
      return { data: [], error: null };
    });
    expect(called).toBe(false);
    expect(data).toEqual([]);
  });
});

describe("selectAllPages", () => {
  it("keeps reading until a short page", async () => {
    const rows = Array.from({ length: 2345 }, (_, i) => i);
    const { data, error } = await selectAllPages(async (from, to) => ({
      data: rows.slice(from, to + 1),
      error: null,
    }));
    expect(error).toBeNull();
    expect(data).toHaveLength(2345);
  });

  it("returns what it has and the error when a page fails", async () => {
    const { data, error } = await selectAllPages(async (from) =>
      from === 0
        ? { data: Array.from({ length: 1000 }, (_, i) => i), error: null }
        : { data: null, error: new Error("boom") },
    );
    expect(data).toHaveLength(1000);
    expect(error).toBeInstanceOf(Error);
  });
});
