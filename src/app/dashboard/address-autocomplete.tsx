"use client";

import { useEffect, useRef, useState } from "react";
import type { GeocodeResult } from "@/app/api/geocode/route";

export type { GeocodeResult };

// If the typed text ends in "<house number>-<apartment number>" (or "/"),
// e.g. "Genių g. 14-2", split off the apartment part so it can fill a
// separate field, and search on the plain address without it — the
// geocoder has no idea what a specific apartment number is.
function extractApartmentNumber(raw: string): {
  searchQuery: string;
  apartmentNumber: string | null;
} {
  const match = raw.match(/^(.*?\d+)\s*[-/]\s*(\d+[a-zA-Z]?)\b(.*)$/);
  if (!match) return { searchQuery: raw, apartmentNumber: null };

  const [, beforeApartment, apartmentNumber, after] = match;
  return { searchQuery: `${beforeApartment}${after}`, apartmentNumber };
}

// Small OSM embed centered on a point — no API key needed. The bbox is a
// fixed size around the marker so every preview reads at roughly the same
// "street" zoom, regardless of how OSM itself sized that place's bounds.
function MapPreview({ lat, lon }: { lat: number; lon: number }) {
  const dLon = 0.003;
  const dLat = 0.0018;
  const bbox = [lon - dLon, lat - dLat, lon + dLon, lat + dLat].join(",");
  const src = `https://www.openstreetmap.org/export/embed.html?bbox=${bbox}&layer=mapnik&marker=${lat}%2C${lon}`;
  const fullMapHref = `https://www.openstreetmap.org/?mlat=${lat}&mlon=${lon}#map=18/${lat}/${lon}`;

  return (
    <div className="mt-2 overflow-hidden rounded-lg border border-navy-900/10">
      <iframe
        key={`${lat},${lon}`}
        src={src}
        title="Vietos žemėlapis"
        loading="lazy"
        style={{ border: 0 }}
        className="h-40 w-full"
      />
      <a
        href={fullMapHref}
        target="_blank"
        rel="noreferrer"
        className="block bg-navy-50 px-2 py-1 text-center text-xs text-navy-700 hover:underline"
      >
        Atidaryti didesniame žemėlapyje
      </a>
    </div>
  );
}

// A search-to-prefill box — it never submits its own value. Selecting a
// result just hands the parsed address back via onSelect; the caller
// decides which existing form field(s) to fill with it. Also shows a small
// map preview of whatever was last selected.
export function AddressAutocomplete({
  placeholder = "Ieškoti adreso (kaip žemėlapyje)...",
  onSelect,
}: {
  placeholder?: string;
  onSelect: (result: GeocodeResult, apartmentNumber: string | null) => void;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<GeocodeResult[]>([]);
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [coords, setCoords] = useState<{ lat: number; lon: number } | null>(null);
  const suppressNextFetchRef = useRef(false);

  const { searchQuery, apartmentNumber } = extractApartmentNumber(query);
  const queryTooShort = searchQuery.trim().length < 3;
  if (queryTooShort && results.length > 0) {
    setResults([]);
  }

  useEffect(() => {
    if (queryTooShort) return;

    if (suppressNextFetchRef.current) {
      suppressNextFetchRef.current = false;
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/geocode?q=${encodeURIComponent(searchQuery)}`,
          { signal: controller.signal },
        );
        const data = await res.json();
        setResults(data.results ?? []);
        setOpen(true);
      } catch {
        // Aborted (superseded by a newer keystroke) or a network hiccup —
        // nothing to show for this particular request.
      } finally {
        setLoading(false);
      }
    }, 400);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [searchQuery, queryTooShort]);

  function handleSelect(result: GeocodeResult) {
    suppressNextFetchRef.current = true;
    onSelect(result, apartmentNumber);
    setQuery(result.label);
    setOpen(false);
    setResults([]);
    setCoords(result.lat != null && result.lon != null ? { lat: result.lat, lon: result.lon } : null);
  }

  return (
    <div className="relative">
      <input
        type="text"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onFocus={() => results.length > 0 && setOpen(true)}
        onBlur={() => setTimeout(() => setOpen(false), 150)}
        placeholder={placeholder}
        className="field-input"
      />

      {loading && (
        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-xs text-navy-950/40">
          Ieškoma...
        </span>
      )}

      {open && results.length > 0 && (
        <ul className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-navy-900/10 bg-white shadow-lg">
          {results.map((r, i) => (
            <li key={i}>
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => handleSelect(r)}
                className="block w-full truncate px-3 py-2 text-left text-sm hover:bg-navy-50"
              >
                {r.label}
              </button>
            </li>
          ))}
        </ul>
      )}

      {coords && <MapPreview lat={coords.lat} lon={coords.lon} />}
    </div>
  );
}
