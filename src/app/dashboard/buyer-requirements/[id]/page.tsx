import { getAuthUser, getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { notFound, redirect } from "next/navigation";
import { RequirementView } from "../requirement-view";
import { matchingListings, type MatchListing } from "../matching";
import { MATCH_LISTING_COLUMNS, REQUIREMENT_COLUMNS } from "../requirement-constants";
import type { BuyerRequirement } from "../buyer-requirements-manager";
import type { LinkOption } from "../../tasks/task-constants";
import { selectAllPages } from "@/lib/supabase/batch-queries";

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const supabase = await createClient();
  const { data } = await supabase
    .from("buyer_requirements")
    .select("title")
    .eq("id", id)
    .maybeSingle();
  return { title: (data?.title as string | undefined) || "Kliento poreikis" };
}

export default async function BuyerRequirementPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const user = await getAuthUser();
  if (!user) redirect(`/login?redirect=/dashboard/buyer-requirements/${id}`);

  const profile = await getCurrentProfile();
  if (!profile?.org_id) notFound();
  const orgId = profile.org_id;

  const { data: row } = await supabase
    .from("buyer_requirements")
    .select(REQUIREMENT_COLUMNS)
    .eq("id", id)
    .maybeSingle();

  if (!row) notFound();

  const requirement = row as unknown as BuyerRequirement;

  const [{ data: listingRows }, { data: clientRows }] = await Promise.all([
    selectAllPages((from, to) =>
      supabase
        .from("listings")
        .select(MATCH_LISTING_COLUMNS)
        .eq("org_id", orgId)
        .eq("status", "active")
        .order("id")
        .range(from, to),
    ),
    selectAllPages((from, to) =>
      supabase
        .from("clients")
        .select("id, first_name, last_name, company_name")
        .order("created_at", { ascending: false })
        .order("id")
        .range(from, to),
    ),
  ]);

  const clients: LinkOption[] = (clientRows ?? []).map((c) => ({
    id: c.id as string,
    label:
      [c.first_name, c.last_name].filter(Boolean).join(" ") ||
      (c.company_name as string | null) ||
      "Be pavadinimo",
  }));

  const clientLabel = requirement.client_id
    ? (clients.find((c) => c.id === requirement.client_id)?.label ?? null)
    : null;

  const listings = (listingRows ?? []) as unknown as MatchListing[];
  const matches = matchingListings(requirement, listings);

  // The object that closed this requirement may well be archived by now,
  // so it is fetched on its own rather than looked up among the matches.
  const { data: matchedRow } = requirement.matched_listing_id
    ? await supabase
        .from("listings")
        .select(MATCH_LISTING_COLUMNS)
        .eq("id", requirement.matched_listing_id)
        .maybeSingle()
    : { data: null };

  return (
    <RequirementView
      requirement={requirement}
      clientLabel={clientLabel}
      clients={clients}
      matches={matches}
      matchedListing={(matchedRow as unknown as MatchListing | null) ?? null}
    />
  );
}
