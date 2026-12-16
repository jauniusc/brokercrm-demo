import { getAuthUser } from "@/lib/auth";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { DEMO_MODE } from "@/lib/demo";

export async function GET(request: Request) {

  const user = await getAuthUser();

  if (!user) return NextResponse.redirect(new URL("/login", request.url));

  if (DEMO_MODE) {
    return NextResponse.redirect(new URL("/dashboard/settings?google_error=demo", request.url));
  }

  const clientId = process.env.GOOGLE_CLIENT_ID;

  if (!clientId) {
    return new NextResponse(
      "Trūksta GOOGLE_CLIENT_ID aplinkos kintamojo.",
      { status: 500 },
    );
  }

  const state = crypto.randomUUID();
  const cookieStore = await cookies();

  cookieStore.set("google_oauth_state", state, {
    httpOnly: true,
    secure: true,
    sameSite: "lax",
    maxAge: 600,
    path: "/",
  });

  const redirectUri = `${new URL(request.url).origin}/api/auth/google/callback`;

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: redirectUri,
    response_type: "code",
    // calendar.events (not the read-only scope) so CRM tasks can also be
    // pushed to the user's Google Calendar, not just read from it.
    scope: "https://www.googleapis.com/auth/calendar.events",
    access_type: "offline",
    prompt: "consent",
    state,
  });

  return NextResponse.redirect(
    `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`,
  );
}
