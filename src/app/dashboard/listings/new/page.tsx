import { getAuthUser, getCurrentProfile } from "@/lib/auth";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { getLocationSuggestions } from "../get-location-suggestions";
import { NewListingForm } from "./new-listing-form";

export const metadata = { title: "Naujas skelbimas" };

export default async function NewListingPage() {
  const supabase = await createClient();

  const user = await getAuthUser();

  if (!user) redirect("/login?redirect=/dashboard/listings/new");

  const profile = await getCurrentProfile();

  const locationSuggestions = profile?.org_id
    ? await getLocationSuggestions(supabase, profile.org_id)
    : undefined;

  return (
    <div className="space-y-6">
      <div>
        <Link
          href="/dashboard/listings"
          className="text-sm font-medium text-navy-950/60 hover:text-navy-950"
        >
          ← Atgal į skelbimus
        </Link>

        <h1 className="mt-2 text-2xl font-extrabold tracking-tight text-navy-950">
          Naujas skelbimas
        </h1>
      </div>

      <NewListingForm locationSuggestions={locationSuggestions} />
    </div>
  );
}
