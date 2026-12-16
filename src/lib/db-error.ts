type DbError = { message: string; code?: string | null };

// P0001 is a trigger's RAISE EXCEPTION — every one in this codebase is a
// hand-written Lithuanian message meant for the person using the app (see
// e.g. enforce_listing_editor_ids_change). Anything else is a raw
// Postgres/PostgREST error — constraint names, column names, driver
// text — that must never reach the browser. The real message is still
// logged here for debugging.
export function dbError(error: DbError): Error {
  if (error.code === "P0001") return new Error(error.message);

  console.error("Database error:", error);
  return new Error("Įvyko klaida atliekant veiksmą. Pabandykite dar kartą.");
}
