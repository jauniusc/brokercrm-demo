// Two limits of PostgREST that silently cut results short once an agency
// has a few hundred records:
//
// * `.in("id", ids)` puts every id into the request URL. A few hundred
//   UUIDs push it past what proxies accept, and the whole query fails.
// * A single request returns at most `max_rows` rows (1000 on Supabase by
//   default) — anything past that is dropped without an error.
//
// These helpers split the work so neither limit is ever reached.

type QueryResult<T> = PromiseLike<{ data: T[] | null; error: unknown }>;

const IN_CHUNK_SIZE = 150;
const PAGE_SIZE = 1000;
// A safety net, not a business rule: no CRM list here should ever need more.
const MAX_PAGES = 50;

/**
 * Runs `run` once per slice of `ids` (in parallel) and concatenates the rows.
 * Use instead of a single `.in(column, ids)` when `ids` may be long.
 */
export async function selectInChunks<T>(
  ids: readonly string[],
  run: (chunk: string[]) => QueryResult<T>,
): Promise<{ data: T[] }> {
  const unique = Array.from(new Set(ids));
  if (unique.length === 0) return { data: [] };

  const chunks: string[][] = [];
  for (let i = 0; i < unique.length; i += IN_CHUNK_SIZE) {
    chunks.push(unique.slice(i, i + IN_CHUNK_SIZE));
  }

  const results = await Promise.all(chunks.map((chunk) => run(chunk)));
  const data: T[] = [];
  for (const result of results) {
    if (result.error) console.error("Chunked query failed:", result.error);
    if (result.data) data.push(...result.data);
  }
  return { data };
}

/**
 * Pages through a query with `.range()` until it runs dry, so a list longer
 * than one response still comes back whole. `build` must apply a stable
 * order (e.g. created_at plus id) for the pages not to overlap.
 */
export async function selectAllPages<T>(
  build: (from: number, to: number) => QueryResult<T>,
): Promise<{ data: T[]; error: unknown }> {
  const data: T[] = [];
  for (let page = 0; page < MAX_PAGES; page++) {
    const from = page * PAGE_SIZE;
    const { data: rows, error } = await build(from, from + PAGE_SIZE - 1);
    if (error) {
      console.error("Paged query failed:", error);
      return { data, error };
    }
    if (!rows || rows.length === 0) break;
    data.push(...rows);
    if (rows.length < PAGE_SIZE) break;
  }
  return { data, error: null };
}
