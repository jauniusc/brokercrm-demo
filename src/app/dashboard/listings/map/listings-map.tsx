"use client";

import { useEffect, useRef } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";

export type MapListing = {
  id: string;
  title: string;
  price: number | null;
  lat: number;
  lon: number;
  thumbnailUrl: string | null;
};

const LITHUANIA_CENTER: [number, number] = [55.1694, 23.8813];

function escapeHtml(value: string) {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

// A bold teardrop pin (not Leaflet's default marker) so a listing stands
// out clearly against the map, with room for the accent color.
//
// No CSS transform here on purpose: iconAnchor below already tells Leaflet
// to place the pin's tip on the coordinate. Wrapping this in a
// translate(-50%, -100%) div shifted it a further 17px left and 44px up —
// a constant pixel offset, so it looked fine zoomed in (a few metres) and
// put Vilnius listings over Greenland at world zoom.
const PIN_HTML = `
  <svg width="34" height="44" viewBox="0 0 34 44" xmlns="http://www.w3.org/2000/svg">
    <path d="M17 0C7.611 0 0 7.611 0 17c0 12.75 17 27 17 27s17-14.25 17-27C34 7.611 26.389 0 17 0z" fill="#1e293b" stroke="white" stroke-width="2.5"/>
    <circle cx="17" cy="17" r="7" fill="white"/>
  </svg>
`;

const pinIcon = L.divIcon({
  className: "",
  html: PIN_HTML,
  iconSize: [34, 44],
  iconAnchor: [17, 44],
  popupAnchor: [0, -40],
});

export function ListingsMap({ listings }: { listings: MapListing[] }) {
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const map = L.map(containerRef.current);

    L.tileLayer("https://tile.openstreetmap.org/{z}/{x}/{y}.png", {
      attribution: "&copy; OpenStreetMap contributors",
      maxZoom: 19,
    }).addTo(map);

    if (listings.length === 0) {
      map.setView(LITHUANIA_CENTER, 7);
    } else {
      listings.forEach((listing) => {
        const priceLabel =
          listing.price != null
            ? `${Number(listing.price).toLocaleString("lt-LT")} €`
            : "";
        const title = escapeHtml(listing.title);
        const href = `/dashboard/listings/${listing.id}`;

        const imageHtml = listing.thumbnailUrl
          ? `<a href="${href}"><img src="${escapeHtml(listing.thumbnailUrl)}" loading="lazy" style="width:220px;height:140px;object-fit:cover;border-radius:8px;display:block;margin-bottom:8px;" /></a>`
          : "";

        const popupHtml = `
          <div style="min-width:180px;">
            ${imageHtml}
            <a href="${href}" style="font-weight:600;color:#0f172a;text-decoration:none;font-size:14px;">${title}</a>
            ${priceLabel ? `<div style="margin-top:2px;color:#0f172a;font-weight:600;">${priceLabel}</div>` : ""}
          </div>
        `;

        L.marker([listing.lat, listing.lon], { icon: pinIcon })
          .addTo(map)
          .bindPopup(popupHtml, { maxWidth: 260 });
      });

      const bounds = L.latLngBounds(listings.map((l) => [l.lat, l.lon]));
      map.fitBounds(bounds, { padding: [30, 30], maxZoom: 15 });
    }

    return () => {
      map.remove();
    };
  }, [listings]);

  return <div ref={containerRef} className="h-[70vh] w-full" />;
}
