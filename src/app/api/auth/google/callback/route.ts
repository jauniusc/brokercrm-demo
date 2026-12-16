import { getAuthUser } from "@/lib/auth";
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  const state = url.searchParams.get("state");
  const oauthError = url.searchParams.get("error");

  const cookieStore = await cookies();
  const expectedState = cookieStore.get("google_oauth_state")?.value;
  cookieStore.delete("google_oauth_state");

  const settingsUrl = (params: string) =>
    new URL(`/dashboard/settings?${params}`, request.url);

  if (oauthError) {
    return NextResponse.redirect(
      settingsUrl(`google_error=${encodeURIComponent(oauthError)}`),
    );
  }

  if (!code || !state || state !== expectedState) {
    return NextResponse.redirect(settingsUrl("google_error=invalid_state"));
  }

  const supabase = await createClient();

  const user = await getAuthUser();

  if (!user) return NextResponse.redirect(new URL("/login", request.url));

  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    return NextResponse.redirect(settingsUrl("google_error=missing_config"));
  }

  const redirectUri = `${url.origin}/api/auth/google/callback`;

  const tokenResponse = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
      grant_type: "authorization_code",
    }),
  });

  if (!tokenResponse.ok) {
    return NextResponse.redirect(
      settingsUrl("google_error=token_exchange_failed"),
    );
  }

  const tokens: {
    access_token: string;
    refresh_token?: string;
    expires_in: number;
  } = await tokenResponse.json();

  if (!tokens.refresh_token) {
    // Google only issues a refresh_token on first consent. If the app was
    // already authorized before without `prompt=consent` taking effect,
    // there won't be one — ask the user to revoke access and reconnect.
    return NextResponse.redirect(
      settingsUrl("google_error=no_refresh_token"),
    );
  }

  const expiry = new Date(
    Date.now() + tokens.expires_in * 1000,
  ).toISOString();

  const { error: rpcError } = await supabase.rpc(
    "set_google_calendar_tokens",
    {
      access_token: tokens.access_token,
      refresh_token: tokens.refresh_token,
      expiry,
    },
  );

  if (rpcError) {
    // The raw database message stays in the server log, not the URL bar.
    console.error("Saving Google tokens failed:", rpcError);
    return NextResponse.redirect(settingsUrl("google_error=save_failed"));
  }

  return NextResponse.redirect(settingsUrl("google=connected"));
}
