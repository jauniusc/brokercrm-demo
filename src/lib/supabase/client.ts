import { createBrowserClient } from "@supabase/ssr";

export function createClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!url || !key) {
    throw new Error(
      "Trūksta NEXT_PUBLIC_SUPABASE_URL arba NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY. " +
        "Šie kintamieji į kliento bundle'ą įsirašo build metu — Vercel'yje po jų pridėjimo būtinas naujas deploy.",
    );
  }

  return createBrowserClient(url, key);
}
