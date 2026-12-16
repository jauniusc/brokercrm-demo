import { createAdminClient } from "@/lib/supabase/admin";

type GoogleTokenResponse = {
  access_token: string;
  expires_in: number;
};

async function refreshAccessToken(
  refreshToken: string,
): Promise<GoogleTokenResponse> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    throw new Error("Trūksta GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET.");
  }

  const response = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
        signal: AbortSignal.timeout(10_000),
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: clientId,
      client_secret: clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
  });

  if (!response.ok) {
    throw new Error(
      "Nepavyko atnaujinti Google Calendar prieigos — gali reikėti prisijungti iš naujo (Nustatymai).",
    );
  }

  return response.json();
}

// OAuth tokens live in public.user_google_tokens, which has no RLS policies
// at all — only the service-role client can read or write them, so no
// browser session (including a colleague who can see the rest of a profile
// row) can ever get at them. Callers pass the id of the user whose calendar
// is being touched and must already have authorized that access: the
// signed-in user's own calendar, or a task the caller was allowed to write.
async function getValidAccessToken(userId: string): Promise<string | null> {
  const admin = createAdminClient();

  const { data: tokens } = await admin
    .from("user_google_tokens")
    .select("access_token, refresh_token, token_expiry")
    .eq("user_id", userId)
    .maybeSingle();

  const refreshToken = tokens?.refresh_token as string | null | undefined;
  if (!refreshToken) return null;

  let accessToken = tokens?.access_token as string | null;
  const expiry = tokens?.token_expiry
    ? new Date(tokens.token_expiry as string)
    : null;

  const needsRefresh =
    !accessToken || !expiry || expiry.getTime() - Date.now() < 60_000;

  if (needsRefresh) {
    const refreshed = await refreshAccessToken(refreshToken);
    accessToken = refreshed.access_token;

    // Written back to this user's own row by id. The set_google_calendar_tokens
    // RPC targets auth.uid(), so calling it here would store the token on
    // whoever happens to be signed in — e.g. an admin editing someone's task.
    await admin
      .from("user_google_tokens")
      .update({
        access_token: accessToken,
        token_expiry: new Date(Date.now() + refreshed.expires_in * 1000).toISOString(),
        updated_at: new Date().toISOString(),
      })
      .eq("user_id", userId);
  }

  return accessToken;
}

export type PushableTask = {
  title: string;
  description: string | null;
  start_time: string;
  end_time: string | null;
  location?: string | null;
  /** Minutes before the start to pop a reminder, or null for none. */
  reminder_minutes?: number | null;
};

// The event body both the create and the update call send. A task with a
// reminder overrides Google's calendar defaults; one without says so
// explicitly, so removing a reminder in the CRM removes it on Google too.
function eventBody(task: PushableTask) {
  const endTime =
    task.end_time ?? new Date(new Date(task.start_time).getTime() + 30 * 60_000).toISOString();

  return {
    summary: task.title,
    description: task.description ?? undefined,
    location: task.location ?? undefined,
    start: { dateTime: task.start_time },
    end: { dateTime: endTime },
    reminders:
      task.reminder_minutes === null || task.reminder_minutes === undefined
        ? { useDefault: false, overrides: [] }
        : { useDefault: false, overrides: [{ method: "popup", minutes: task.reminder_minutes }] },
  };
}

// One-way push: CRM task -> a user's Google Calendar. Silently no-ops
// (returns null) if Google isn't connected or the call fails — a task must
// never fail to save just because its owner hasn't connected Google, or
// because Google is briefly unavailable.
export async function pushTaskToGoogle(
  userId: string,
  task: PushableTask,
): Promise<string | null> {
  let accessToken: string | null;
  try {
    accessToken = await getValidAccessToken(userId);
  } catch {
    return null;
  }
  if (!accessToken) return null;

  try {
    const response = await fetch(
      "https://www.googleapis.com/calendar/v3/calendars/primary/events",
      {
        method: "POST",
        signal: AbortSignal.timeout(10_000),
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(eventBody(task)),
      },
    );
    if (!response.ok) return null;
    const data: { id?: string } = await response.json();
    return data.id ?? null;
  } catch {
    return null;
  }
}

export async function updateGoogleTaskEvent(
  userId: string,
  googleEventId: string,
  task: PushableTask,
): Promise<boolean> {
  let accessToken: string | null;
  try {
    accessToken = await getValidAccessToken(userId);
  } catch {
    return false;
  }
  if (!accessToken) return false;

  try {
    const response = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(googleEventId)}`,
      {
        method: "PATCH",
        signal: AbortSignal.timeout(10_000),
        headers: {
          Authorization: `Bearer ${accessToken}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify(eventBody(task)),
      },
    );
    return response.ok;
  } catch {
    return false;
  }
}

export async function deleteGoogleTaskEvent(
  userId: string,
  googleEventId: string,
): Promise<void> {
  let accessToken: string | null;
  try {
    accessToken = await getValidAccessToken(userId);
  } catch {
    return;
  }
  if (!accessToken) return;

  try {
    await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/primary/events/${encodeURIComponent(googleEventId)}`,
      {
        method: "DELETE",
        headers: { Authorization: `Bearer ${accessToken}` },
        signal: AbortSignal.timeout(10_000),
      },
    );
    // A 404/410 here just means it was already gone on Google's side —
    // nothing to reconcile, so the response isn't checked.
  } catch {
    // Best-effort — the local task is being deleted either way.
  }
}
