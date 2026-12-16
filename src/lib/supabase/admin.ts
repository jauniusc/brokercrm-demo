import { createClient } from "@supabase/supabase-js";

// Service-role client — bypasses RLS. Only import this from server actions
// or route handlers, never from client components.
export function createAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error(
      "Trūksta NEXT_PUBLIC_SUPABASE_URL arba SUPABASE_SERVICE_ROLE_KEY aplinkos kintamųjų. " +
        "Vercel'yje: Project Settings → Environment Variables, tada padaryk naują deploy.",
    );
  }

  return createClient(url, serviceRoleKey, {
    auth: {
      autoRefreshToken: false,
      persistSession: false,
    },
  });
}
