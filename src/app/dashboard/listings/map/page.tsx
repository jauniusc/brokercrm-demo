import { getAuthUser, getCurrentProfile } from "@/lib/auth";
import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { MapClient } from "./map-client";
import { selectAllPages } from "@/lib/supabase/batch-queries";

export const metadata = { title: "Objektų žemėlapis" };

export default async function ListingsMapPage() {
  const supabase = await createClient();

  const user = await getAuthUser();

  if (!user) redirect("/login?redirect=/dashboard/listings/map");

  const profile = await getCurrentProfile();

  if (!profile?.org_id) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-navy-950">Skelbimai žemėlapyje</h1>
        <p className="mt-2 text-sm text-navy-950/60">
          Turi priklausyti organizacijai, kad galėtum matyti skelbimus.
        </p>
      </div>
    );
  }

  const orgId = profile.org_id;
  const { data: listings, error } = await selectAllPages((from, to) =>
    supabase
      .from("listings")
      .select("id, title, price, lat, lon, cover_image_path")
      .eq("org_id", orgId)
      .not("lat", "is", null)
      .not("lon", "is", null)
      .order("id")
      .range(from, to),
  );

  if (error) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-navy-950">Skelbimai žemėlapyje</h1>
        <p className="mt-2 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          Nepavyko įkelti skelbimų. Perkrauk puslapį po kelių sekundžių.
        </p>
      </div>
    );
  }

  const coverPaths = (listings ?? [])
    .map((l) => l.cover_image_path as string | null)
    .filter((path): path is string => Boolean(path));

  const { data: signedUrls } = coverPaths.length
    ? await supabase.storage.from("listing-images").createSignedUrls(coverPaths, 3600)
    : { data: [] };

  const urlByPath = Object.fromEntries(
    (signedUrls ?? []).map((s) => [s.path, s.signedUrl]),
  );

  const mapListings = (listings ?? []).map((l) => ({
    id: l.id as string,
    title: l.title as string,
    price: l.price as number | null,
    lat: l.lat as number,
    lon: l.lon as number,
    thumbnailUrl: l.cover_image_path
      ? (urlByPath[l.cover_image_path as string] ?? null)
      : null,
  }));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-navy-950">
            Skelbimai žemėlapyje
          </h1>
          <p className="mt-1 text-sm text-navy-950/60">
            {mapListings.length} iš jų turi nustatytą vietą žemėlapyje.
          </p>
        </div>

        <Link href="/dashboard/listings" className="btn-secondary">
          ← Atgal į sąrašą
        </Link>
      </div>

      <div className="card overflow-hidden p-0">
        <MapClient listings={mapListings} />
      </div>
    </div>
  );
}
