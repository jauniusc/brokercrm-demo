import { getAuthUser, getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { BuyerRequirementsManager, type BuyerRequirement } from "./buyer-requirements-manager";
import { matchingListings, type MatchListing } from "./matching";
import { MATCH_LISTING_COLUMNS, REQUIREMENT_COLUMNS } from "./requirement-constants";
import type { LinkOption } from "../tasks/task-constants";
import { selectAllPages } from "@/lib/supabase/batch-queries";

export const metadata = { title: "Klientų poreikiai" };

export default async function BuyerRequirementsPage() {
  const supabase = await createClient();

  const user = await getAuthUser();

  if (!user) redirect("/login?redirect=/dashboard/buyer-requirements");

  const profile = await getCurrentProfile();

  if (!profile?.org_id) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-navy-950">Klientų poreikiai</h1>
        <p className="mt-2 text-sm text-navy-950/60">
          Turi priklausyti organizacijai, kad galėtum matyti pirkėjų poreikius.
        </p>
      </div>
    );
  }

  const orgId = profile.org_id;

  // None of the three waits on another, so they go out together, each read
  // whole rather than cut at one response's 1000 rows.
  const [{ data: requirementRows, error }, { data: listingRows }, { data: clientRows }] =
    await Promise.all([
      selectAllPages((from, to) =>
        supabase
          .from("buyer_requirements")
          .select(REQUIREMENT_COLUMNS)
          .order("created_at", { ascending: false })
          .order("id")
          .range(from, to),
      ),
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

  const listings = listingRows as unknown as MatchListing[];

  if (error) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-navy-950">Klientų poreikiai</h1>
        <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          Nepavyko įkelti poreikių. Perkrauk puslapį po kelių sekundžių.
        </p>
      </div>
    );
  }

  const requirements = requirementRows as unknown as BuyerRequirement[];

  const clients: LinkOption[] = (clientRows ?? []).map((c) => ({
    id: c.id as string,
    label:
      [c.first_name, c.last_name].filter(Boolean).join(" ") ||
      (c.company_name as string | null) ||
      "Be pavadinimo",
  }));

  const clientById = Object.fromEntries(clients.map((c) => [c.id, c.label]));

  const matchesByRequirement = Object.fromEntries(
    requirements
      .filter((r) => r.status !== "archived")
      .map((r) => [r.id, matchingListings(r, listings)]),
  );

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-navy-950">
          Klientų poreikiai
        </h1>
        <p className="mt-1 text-sm text-navy-950/60">
          Ko ieško klientai — kad būtų lengviau surasti tinkantį skelbimą.
        </p>
      </div>

      <BuyerRequirementsManager
        requirements={requirements}
        clientById={clientById}
        clients={clients}
        matchesByRequirement={matchesByRequirement}
      />
    </div>
  );
}
