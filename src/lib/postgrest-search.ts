// Builds a PostgREST `or=(...)` filter that matches `term` in any of the
// given columns. Unquoted values there are split on commas and parentheses,
// so searching "Gedimino pr. 9, Vilnius" used to break the whole query;
// quoting the pattern (with quotes and backslashes escaped) makes any typed
// text safe to search for.
export function ilikeAnyColumn(columns: string[], term: string) {
  const escaped = term.replace(/[\\"]/g, "\\$&");
  return columns.map((column) => `${column}.ilike."%${escaped}%"`).join(",");
}
