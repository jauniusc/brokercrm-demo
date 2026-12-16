import { createClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

function distinctSorted(values: (string | null)[]) {
  return Array.from(new Set(values.filter((v): v is string => !!v))).sort(
    (a, b) => a.localeCompare(b, "lt"),
  );
}

export async function getLocationSuggestions(
  supabase: SupabaseServerClient,
  orgId: string,
) {
  const { data } = await supabase
    .from("listings")
    .select("municipality, settlement, microdistrict, street")
    .eq("org_id", orgId);

  return {
    municipalities: distinctSorted((data ?? []).map((l) => l.municipality)),
    settlements: distinctSorted((data ?? []).map((l) => l.settlement)),
    microdistricts: distinctSorted((data ?? []).map((l) => l.microdistrict)),
    streets: distinctSorted((data ?? []).map((l) => l.street)),
  };
}
