import { headers } from "next/headers";

// Origin of the current request, for links in outgoing emails. APP_URL,
// when set (e.g. "https://crm.example.lt"), wins over the request's Host
// header — a password-reset link should never point at whatever host a
// request claimed to be for.
export async function requestOrigin() {
  const configured = process.env.APP_URL?.trim();
  if (configured) {
    try {
      return new URL(configured).origin;
    } catch {
      console.error("APP_URL is not a valid URL:", configured);
    }
  }

  const headersList = await headers();
  const host = headersList.get("host");
  // Vercel sets x-forwarded-proto; locally any *.localhost host is plain http
  // (not just "localhost" — e.g. owner.localhost:3000 when testing roles).
  const hostname = host?.split(":")[0] ?? "";
  const protocol =
    headersList.get("x-forwarded-proto")?.split(",")[0].trim() ||
    (hostname === "localhost" || hostname.endsWith(".localhost") ? "http" : "https");

  return `${protocol}://${host}`;
}

// A one-time sign-in link for invitation and password-reset emails. It
// opens /auth/confirm, which verifies the token on the server and then
// sends the person to set their own password — so no password is ever
// written into an email.
export function authConfirmLink(
  origin: string,
  hashedToken: string,
  type: "invite" | "recovery",
) {
  const url = new URL("/auth/confirm", origin);
  url.searchParams.set("token_hash", hashedToken);
  url.searchParams.set("type", type);
  url.searchParams.set("next", "/auth/set-password");
  return url.toString();
}
