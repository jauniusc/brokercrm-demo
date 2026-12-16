import { cache } from "react";
import { createClient } from "@/lib/supabase/server";

export type AuthUser = { id: string; email: string | undefined };

// The signed-in user, verified from the session JWT against the project's
// asymmetric signing keys (auth-js keeps them cached in memory), so it costs
// no round trip to Supabase Auth — getUser() made one on every call, often
// three times per navigation (proxy, layout, page). cache() also shares one
// answer between the layout and the page rendering the same request.
export const getAuthUser = cache(async (): Promise<AuthUser | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  const claims = data?.claims;
  if (error || !claims?.sub) return null;
  return { id: claims.sub, email: typeof claims.email === "string" ? claims.email : undefined };
});

// The signed-in user's own profile row. The dashboard layout and nearly every
// page need it, so one query per request serves them all.
export const getCurrentProfile = cache(async () => {
  const user = await getAuthUser();
  if (!user) return null;

  const supabase = await createClient();
  const { data } = await supabase
    .from("profiles")
    .select("org_id, role, is_platform_admin, full_name, avatar_url, organizations ( name )")
    .eq("id", user.id)
    .maybeSingle();

  return data;
});
