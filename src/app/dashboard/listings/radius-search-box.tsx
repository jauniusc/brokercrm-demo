"use client";

import dynamic from "next/dynamic";
import { useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";

// Leaflet touches `window` on import, so the picker only loads in the
// browser — and only once the panel is actually opened.
const LocationPinPicker = dynamic(
  () => import("./location-pin-picker").then((m) => m.LocationPinPicker),
  { ssr: false, loading: () => <div className="h-64 w-full animate-pulse rounded-xl bg-navy-100" /> },
);

/**
 * Search by radius: put a point on the map (or type an address to jump
 * there), choose how far around it to look, and the list keeps only the
 * objects inside that circle. Folded away behind its own heading, because
 * most days a broker searches by address instead.
 */
export function RadiusSearchBox({ defaultAddress }: { defaultAddress?: string }) {
  const router = useRouter();
  const searchParams = useSearchParams();

  const isActive = searchParams.has("lat");
  const [open, setOpen] = useState(isActive);
  const [address, setAddress] = useState(defaultAddress ?? "");
  const [radius, setRadius] = useState(searchParams.get("radius") ?? "15");
  const [point, setPoint] = useState<{ lat: number; lon: number } | null>(() => {
    const lat = searchParams.get("lat");
    const lon = searchParams.get("lon");
    return lat && lon ? { lat: Number(lat), lon: Number(lon) } : null;
  });
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function findAddress() {
    if (!address.trim()) return;
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/geocode?q=${encodeURIComponent(address.trim())}`);
      const data = await res.json();
      const first = data.results?.[0];
      if (!first?.lat || !first?.lon) {
        setError("Adreso nepavyko rasti — pažymėk tašką žemėlapyje.");
        return;
      }
      setPoint({ lat: Number(first.lat), lon: Number(first.lon) });
    } catch {
      setError("Nepavyko susisiekti su adresų paieška.");
    } finally {
      setLoading(false);
    }
  }

  function search() {
    if (!point) {
      setError("Pažymėk tašką žemėlapyje.");
      return;
    }
    const params = new URLSearchParams(searchParams.toString());
    params.set("lat", String(point.lat));
    params.set("lon", String(point.lon));
    params.set("radius", radius || "15");
    if (address.trim()) params.set("addr", address.trim());
    else params.delete("addr");
    router.push(`/dashboard/listings?${params.toString()}`);
  }

  function clearRadius() {
    const params = new URLSearchParams(searchParams.toString());
    for (const key of ["lat", "lon", "radius", "addr"]) params.delete(key);
    setPoint(null);
    router.push(`/dashboard/listings?${params.toString()}`);
  }

  return (
    <div className="card p-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <span className="text-sm font-medium text-navy-950">
          📍 Paieška spinduliu
          {isActive && (
            <span className="ml-2 text-xs font-normal text-navy-950/50">
              įjungta — {searchParams.get("radius")} km
            </span>
          )}
        </span>
        <span className="shrink-0 text-xs whitespace-nowrap text-navy-950/40">
          {open ? "Slėpti ▾" : "Rodyti ▸"}
        </span>
      </button>

      {open && (
        <div className="mt-3 space-y-3 border-t border-navy-900/[0.06] pt-3">
          <p className="text-xs text-navy-950/50">
            Spustelėk žemėlapį arba nutempk smeigtuką ten, nuo kur ieškoti — tada pasirink
            spindulį.
          </p>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  findAddress();
                }
              }}
              placeholder="Rasti adresą žemėlapyje (nebūtina)"
              className="filter-search"
            />
            <button
              type="button"
              onClick={findAddress}
              disabled={loading || !address.trim()}
              className="filter-btn disabled:opacity-50"
            >
              {loading ? "..." : "Rasti"}
            </button>
          </div>

          <LocationPinPicker
            lat={point?.lat ?? null}
            lon={point?.lon ?? null}
            onChange={(lat, lon) => {
              setPoint({ lat, lon });
              setError(null);
            }}
          />

          <div className="flex flex-wrap items-center gap-2">
            <div className="flex shrink-0 items-center gap-1.5">
              <span className="text-xs text-navy-950/50">Spindulys</span>
              <input
                type="number"
                min={1}
                value={radius}
                onChange={(e) => setRadius(e.target.value)}
                aria-label="Spindulys kilometrais"
                className="filter-control w-16"
              />
              <span className="text-xs text-navy-950/50">km</span>
            </div>

            {[1, 3, 5, 10, 25].map((km) => (
              <button
                key={km}
                type="button"
                onClick={() => setRadius(String(km))}
                className={`rounded-lg px-2 py-1 text-xs font-medium transition-colors ${
                  radius === String(km)
                    ? "bg-navy-900 text-white"
                    : "bg-navy-50 text-navy-950/60 hover:bg-navy-100"
                }`}
              >
                {km} km
              </button>
            ))}

            <button type="button" onClick={search} className="btn-primary btn-sm">
              Ieškoti šiame spindulyje
            </button>

            {isActive && (
              <button type="button" onClick={clearRadius} className="filter-btn-ghost">
                Išjungti
              </button>
            )}
          </div>

          {point && (
            <p className="text-xs text-navy-950/45">
              Taškas: {point.lat.toFixed(5)}, {point.lon.toFixed(5)}
            </p>
          )}
          {error && <p className="text-xs text-red-600">{error}</p>}
        </div>
      )}
    </div>
  );
}
