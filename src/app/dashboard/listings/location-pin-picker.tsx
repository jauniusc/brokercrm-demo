"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

const LITHUANIA_CENTER: [number, number] = [55.1694, 23.8813];

// No CSS transform on the markup: iconAnchor already places the pin's tip
// on the coordinate, and adding translate(-50%, -100%) on top of it shifted
// the pin a further 12px left and 31px up at every zoom level.
const pinIcon = L.divIcon({
  className: "",
  html: `
    <svg width="24" height="31" viewBox="0 0 34 44" xmlns="http://www.w3.org/2000/svg">
      <path d="M17 0C7.611 0 0 7.611 0 17c0 12.75 17 27 17 27s17-14.25 17-27C34 7.611 26.389 0 17 0z" fill="#1e293b" stroke="white" stroke-width="2.5"/>
      <circle cx="17" cy="17" r="7" fill="white"/>
    </svg>
  `,
  iconSize: [24, 31],
  iconAnchor: [12, 31],
});

// Geocoding (Nominatim, free-tier) is never guaranteed to be rooftop-
// accurate — for a lot of addresses it only resolves to street or block
// level. Rather than trust that blindly, let the broker see the pin and
// drag it to the exact spot themselves, which is the only way to
// guarantee precision regardless of the geocoder's own accuracy.
export function LocationPinPicker({
  lat,
  lon,
  onChange,
}: {
  lat: number | null;
  lon: number | null;
  onChange: (lat: number, lon: number) => void;
}) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const markerRef = useRef<L.Marker | null>(null);
  const onChangeRef = useRef(onChange);
  useEffect(() => {
    onChangeRef.current = onChange;
  }, [onChange]);

  useEffect(() => {
    if (!containerRef.current) return;

    const map = L.map(containerRef.current, {
      zoomSnap: 0.5,
      zoomDelta: 0.5,
      wheelPxPerZoomLevel: 100,
    });
    mapRef.current = map;

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    const hasStart = lat != null && lon != null;
    const start: [number, number] = hasStart ? [lat, lon] : LITHUANIA_CENTER;
    map.setView(start, hasStart ? 17 : 7);

    const marker = L.marker(start, { icon: pinIcon, draggable: true }).addTo(map);
    markerRef.current = marker;

    marker.on("dragend", () => {
      const pos = marker.getLatLng();
      onChangeRef.current(pos.lat, pos.lng);
    });

    map.on("click", (e: L.LeafletMouseEvent) => {
      marker.setLatLng(e.latlng);
      onChangeRef.current(e.latlng.lat, e.latlng.lng);
    });

    const raf = requestAnimationFrame(() => map.invalidateSize());

    return () => {
      cancelAnimationFrame(raf);
      map.remove();
    };
    // Deliberately mount-once: lat/lon changes from outside (e.g. picking a
    // new address suggestion) are handled by the effect below instead of
    // tearing down and rebuilding the whole map.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!mapRef.current || !markerRef.current) return;
    if (lat == null || lon == null) return;
    markerRef.current.setLatLng([lat, lon]);
    mapRef.current.setView([lat, lon], Math.max(mapRef.current.getZoom(), 16));
  }, [lat, lon]);

  return (
    // isolate contains Leaflet's internal panes (z-index up to 700 for
    // popups) to this box — without it, they escape past this component's
    // own bounds and render on top of sibling UI like the address
    // autocomplete's suggestion list, even though that list comes first in
    // the DOM and has its own z-index.
    <div className="isolate space-y-1">
      <div
        ref={containerRef}
        className="h-64 w-full overflow-hidden rounded-xl border border-navy-900/10"
      />
      <p className="text-xs text-navy-950/40">
        Jei taškas ne tiksliai ant namo — nutempk jį arba spustelėk teisingą
        vietą žemėlapyje.
      </p>
    </div>
  );
}
