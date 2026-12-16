import { getAuthUser, getCurrentProfile } from "@/lib/auth";
import { signContactPhotos } from "../contact-photo-urls";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { PartnersManager, type Partner, type PartnerReview } from "./partners-manager";

export const metadata = { title: "Partneriai" };

export default async function PartnersPage() {
  const supabase = await createClient();

  const user = await getAuthUser();

  if (!user) redirect("/login?redirect=/dashboard/partners");

  const profile = await getCurrentProfile();

  if (!profile?.org_id) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-navy-950">Partneriai</h1>
        <p className="mt-2 text-sm text-navy-950/60">
          Turi priklausyti organizacijai, kad galėtum matyti partnerius.
        </p>
      </div>
    );
  }

  const { data: partnerRows, error } = await supabase
    .from("partners")
    .select("id, name, category, phone, email, company, notes, created_by, photo_path")
    .order("name");

  if (error) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-navy-950">Partneriai</h1>
        <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          Nepavyko įkelti partnerių: {error.message}
        </p>
      </div>
    );
  }

  const partnerPhotos = await signContactPhotos(
    supabase,
    (partnerRows ?? []).map((p) => p.photo_path as string | null),
  );

  const partners: Partner[] = (partnerRows ?? []).map((p) => ({
    ...p,
    photoUrl: p.photo_path ? (partnerPhotos.get(p.photo_path as string) ?? null) : null,
  }));

  const { data: reviewRows } = partners.length
    ? await supabase
        .from("partner_reviews")
        .select("id, partner_id, rating, comment, created_at")
        .in(
          "partner_id",
          partners.map((p) => p.id),
        )
        .order("created_at", { ascending: false })
    : { data: [] };

  const reviewsByPartner: Record<string, PartnerReview[]> = {};
  for (const review of reviewRows ?? []) {
    const list = (reviewsByPartner[review.partner_id] ??= []);
    list.push(review);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-navy-950">Partneriai</h1>
        <p className="mt-1 text-sm text-navy-950/60">
          Rekomenduojami specialistai — vertintojai, geodezininkai, notarai ir kt.
        </p>
      </div>

      <PartnersManager
        partners={partners}
        orgId={profile.org_id as string}
        reviewsByPartner={reviewsByPartner}
        currentUserId={user.id}
        isOwner={profile.role === "owner"}
      />
    </div>
  );
}
