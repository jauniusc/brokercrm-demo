import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

// Only same-site paths are followed — never "//other.site" or a full URL.
function safeNextPath(value: string | null) {
  return value && value.startsWith("/") && !value.startsWith("//") && !value.startsWith("/\\")
    ? value
    : "/dashboard";
}

// Invitation and password-reset emails link here with a one-time token.
// Verifying it on the server signs the person in (the session cookies are
// set on this response) and sends them on — normally to set a password.
export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);

  const tokenHash = searchParams.get("token_hash");
  const type = searchParams.get("type") as EmailOtpType | null;
  const next = safeNextPath(searchParams.get("next"));

  if (tokenHash && type) {
    const supabase = await createClient();
    const { error } = await supabase.auth.verifyOtp({ type, token_hash: tokenHash });

    if (!error) {
      return NextResponse.redirect(new URL(next, origin));
    }

    console.error("Email link verification failed:", error.message);
  }

  // The set-password page explains an expired or already-used link.
  return NextResponse.redirect(new URL("/auth/set-password", origin));
}
