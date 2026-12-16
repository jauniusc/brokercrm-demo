import { unstable_rethrow } from "next/navigation";

// What a server action returns when it refuses or fails in an expected way
// (no permission, validation). Returned rather than
// thrown: Next.js replaces a thrown error's message in production builds,
// so a thrown "Neturi teisės…" reached the browser as an unreadable
// minified React error.
export type ActionResult = { error?: string } | undefined;

// Runs a server action body and turns anything it throws into a returned
// { error } — except Next.js' own control-flow signals (redirect,
// notFound), which are rethrown so they keep working.
export async function toActionResult(run: () => Promise<unknown>): Promise<ActionResult> {
  try {
    await run();
    return undefined;
  } catch (err) {
    unstable_rethrow(err);
    console.error("Server action failed:", err);
    return {
      error: err instanceof Error && err.message ? err.message : "Nepavyko atlikti veiksmo.",
    };
  }
}
