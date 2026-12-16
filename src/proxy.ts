import { createServerClient } from "@supabase/ssr";
import { NextRequest, NextResponse } from "next/server";

// Lives in src/, next to app/ — Next.js ignores a proxy file at the project
// root when the app uses a src directory, which is what silently happened
// here before. Besides guarding routes, this is the one place an expiring
// Supabase session gets refreshed and its new cookies persisted: Server
// Components can read cookies but can't write them.
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    throw new Error(
      "Trūksta NEXT_PUBLIC_SUPABASE_URL arba NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY aplinkos kintamųjų.",
    );
  }

  const supabase = createServerClient(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },

      setAll(cookiesToSet) {
        // Also written onto the request, so Server Components rendering
        // this same request already see the refreshed session instead of
        // refreshing (and rotating the refresh token) a second time.
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) => {
          response.cookies.set(name, value, options);
        });
      },
    },
  });

  // Verifies the session JWT locally against cached signing keys instead of
  // asking Supabase Auth on every navigation; an expired session is still
  // refreshed here.
  const { data: claimsData } = await supabase.auth.getClaims();
  const user = claimsData?.claims ?? null;

  const { pathname, search } = request.nextUrl;

  // A signed-in visitor has nothing to do on the landing or login page —
  // send them where the login link was meant to take them.
  if (user && (pathname === "/login" || pathname === "/")) {
    const target = request.nextUrl.searchParams.get("redirect");
    const safeTarget =
      target && target.startsWith("/") && !target.startsWith("//") && !target.startsWith("/\\")
        ? target
        : "/dashboard";
    return redirectKeepingCookies(new URL(safeTarget, request.url), response);
  }

  if (
    !user &&
    (pathname.startsWith("/dashboard") || pathname.startsWith("/admin"))
  ) {
    const loginUrl = new URL("/login", request.url);

    // A path, not the full URL — the login page only follows same-site paths.
    loginUrl.searchParams.set("redirect", `${pathname}${search}`);

    return redirectKeepingCookies(loginUrl, response);
  }

  return response;
}

// A redirect is a brand-new response; carry over any session cookies
// Supabase just refreshed, or the browser keeps the stale ones.
function redirectKeepingCookies(target: URL, from: NextResponse) {
  const redirect = NextResponse.redirect(target);
  from.cookies.getAll().forEach((cookie) => redirect.cookies.set(cookie));
  return redirect;
}

export const config = {
  matcher: ["/", "/dashboard/:path*", "/admin/:path*", "/login"],
};
