"use client";

import dynamic from "next/dynamic";
import type { MapListing } from "./listings-map";

// Leaflet touches `window` at module load time, so it can only ever run in
// the browser — ssr: false keeps it out of the server render entirely.
const ListingsMap = dynamic(
  () => import("./listings-map").then((m) => m.ListingsMap),
  {
    ssr: false,
    loading: () => (
      <div className="flex h-[70vh] w-full items-center justify-center text-sm text-navy-950/40">
        Kraunamas žemėlapis...
      </div>
    ),
  },
);

export function MapClient({ listings }: { listings: MapListing[] }) {
  return <ListingsMap listings={listings} />;
}
