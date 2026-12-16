import Link from "next/link";
import { LISTING_PROPERTY_TYPES, LISTING_STATUSES } from "./listing-constants";
import { ListingGallery } from "./listing-gallery";
import { formatZonedDate } from "@/lib/time-zone";

// Every block of the object carries its own "Redaguoti", which opens the
// form scrolled to that block instead of at the top.
function EditLink({ href, anchor }: { href?: string; anchor?: string }) {
  if (!href) return null;
  return (
    <Link
      href={anchor ? `${href}#${anchor}` : href}
      className="shrink-0 text-xs font-medium whitespace-nowrap text-navy-950/45 hover:text-navy-950 hover:underline"
    >
      Redaguoti
    </Link>
  );
}

const propertyTypeLabels = Object.fromEntries(
  LISTING_PROPERTY_TYPES.map((t) => [t.value, t.label]),
);
const statusLabels = Object.fromEntries(
  LISTING_STATUSES.map((s) => [s.value, s.label]),
);

const statusStyles: Record<string, string> = {
  active: "bg-green-100 text-green-700",
  paused: "bg-navy-100 text-navy-600",
  reserved: "bg-amber-100 text-amber-700",
  sold: "bg-navy-950/10 text-navy-950/60",
  rented: "bg-teal-100 text-teal-700",
  archived: "bg-red-50 text-red-600",
};

function yesNo(value: boolean | null) {
  if (value == null) return "—";
  return value ? "Taip" : "Ne";
}

export type ListingViewData = {
  title: string;
  description: string | null;
  address: string | null;
  property_type: string;
  status: string;
  price: number | null;
  area_sqm: number | null;
  rooms: number | null;
  floor: number | null;
  floors_total: number | null;
  year_built: number | null;
  house_number: string | null;
  apartment_number: string | null;
  house_number_visible: boolean;
  apartment_number_visible: boolean;
  building_type: string | null;
  finishing_status: string | null;
  window_orientation: string | null;
  deal_type: string | null;
  subtype: string | null;
  energy_class: string | null;
  country: string | null;
  municipality: string | null;
  settlement: string | null;
  microdistrict: string | null;
  street: string | null;
  has_elevator: boolean | null;
  is_renovated: boolean | null;
  heating_types: string[] | null;
  features: string[] | null;
  extra_rooms: string[] | null;
  amenities: string[] | null;
  security_features: string[] | null;
  land_area_ares: number | null;
  sold_without_land: boolean | null;
  nearest_water_body: string | null;
  water_distance_m: number | null;
  water_source: string[] | null;
  has_solar_panels: boolean | null;
  created_at: string;
};

export function formatLocation(
  listing: Pick<
    ListingViewData,
    | "country"
    | "municipality"
    | "settlement"
    | "microdistrict"
    | "street"
    | "house_number"
    | "apartment_number"
    | "house_number_visible"
    | "apartment_number_visible"
  >,
  isPublic: boolean,
) {
  const parts = [
    listing.municipality,
    listing.settlement,
    listing.microdistrict,
    listing.street,
  ].filter(Boolean);

  const showHouseNumber =
    listing.house_number && (!isPublic || listing.house_number_visible);
  const showApartmentNumber =
    listing.apartment_number &&
    (!isPublic || listing.apartment_number_visible);

  let line = parts.join(", ");

  if (showHouseNumber) {
    line = line ? `${line} ${listing.house_number}` : `${listing.house_number}`;
    if (showApartmentNumber) line += `-${listing.apartment_number}`;
  } else if (showApartmentNumber) {
    line = line
      ? `${line}, but. ${listing.apartment_number}`
      : `but. ${listing.apartment_number}`;
  }

  if (listing.country) {
    line = line ? `${line}, ${listing.country}` : listing.country;
  }

  return line || null;
}

function TagList({
  title,
  values,
  editHref,
  anchor,
}: {
  title: string;
  values: string[] | null;
  editHref?: string;
  anchor?: string;
}) {
  if (!values || values.length === 0) return null;

  return (
    <div className="card p-6">
      <div className="mb-3 flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-navy-950">{title}</p>
        <EditLink href={editHref} anchor={anchor} />
      </div>
      <div className="flex flex-wrap gap-2">
        {values.map((value) => (
          <span key={value} className="badge bg-navy-100 text-navy-800">
            {value}
          </span>
        ))}
      </div>
    </div>
  );
}

export function ListingView({
  listing,
  images,
  isPublic = false,
  hideGallery = false,
  editHref,
}: {
  listing: ListingViewData;
  images: { path: string; url: string }[];
  isPublic?: boolean;
  hideGallery?: boolean;
  /** The object's edit form — given only when this broker may edit it. */
  editHref?: string;
}) {
  const isApartment = listing.property_type === "apartment";
  const isHouse = listing.property_type === "house";
  const isResidential = isApartment || isHouse;
  // Rent is quoted per month; a sale price also gets its price per m².
  const isRent = listing.deal_type === "Nuoma";
  const location = isResidential ? formatLocation(listing, isPublic) : null;

  return (
    <div className="space-y-6">
      {!hideGallery && <ListingGallery images={images} />}

      <div className="card p-4 sm:p-6">
        <div className="flex items-start justify-between gap-3 sm:gap-4">
          <div className="min-w-0">
            <h1 className="text-xl font-extrabold tracking-tight break-words text-navy-950 sm:text-2xl">
              {listing.title}
            </h1>
            {(location ?? listing.address) && (
              <p className="mt-1 text-navy-950/60">
                {location ?? listing.address}
              </p>
            )}
          </div>

          <div className="flex shrink-0 flex-col items-end gap-1.5">
            <span
              className={`badge ${
                statusStyles[listing.status] ?? "bg-navy-100 text-navy-800"
              }`}
            >
              {statusLabels[listing.status] ?? listing.status}
            </span>

            {isResidential && listing.deal_type && (
              <span className="badge bg-navy-900 text-white">
                {listing.deal_type}
              </span>
            )}
          </div>
        </div>

        {listing.price != null && (
          <div className="mt-4 flex flex-wrap items-baseline gap-x-3 gap-y-1">
            <p className="text-2xl font-extrabold text-navy-900 sm:text-3xl">
              {Number(listing.price).toLocaleString("lt-LT")} €{isRent ? " / mėn." : ""}
            </p>
            {!isRent && listing.area_sqm ? (
              <p className="text-sm font-medium text-navy-950/50">
                {Math.round(Number(listing.price) / Number(listing.area_sqm)).toLocaleString("lt-LT")} €/m²
              </p>
            ) : null}
          </div>
        )}
      </div>

      <div className="card p-6">
        <div className="mb-4 flex items-center justify-between gap-2">
          <p className="text-sm font-semibold text-navy-950">Objekto duomenys</p>
          <EditLink href={editHref} anchor="pastatas" />
        </div>
        <div className="grid grid-cols-2 gap-5 sm:grid-cols-4">
        <div>
          <p className="text-xs font-medium text-navy-950/50">Tipas</p>
          <p className="font-semibold text-navy-950">
            {isResidential && listing.subtype
              ? listing.subtype
              : (propertyTypeLabels[listing.property_type] ??
                listing.property_type)}
          </p>
        </div>

        <div>
          <p className="text-xs font-medium text-navy-950/50">Plotas</p>
          <p className="font-semibold text-navy-950">
            {listing.area_sqm != null ? `${listing.area_sqm} m²` : "—"}
          </p>
        </div>

        <div>
          <p className="text-xs font-medium text-navy-950/50">
            Kambarių sk.
          </p>
          <p className="font-semibold text-navy-950">{listing.rooms ?? "—"}</p>
        </div>

        <div>
          <p className="text-xs font-medium text-navy-950/50">Sukurta</p>
          <p className="font-semibold text-navy-950">
            {formatZonedDate(listing.created_at)}
          </p>
        </div>

        {isApartment && (
          <div>
            <p className="text-xs font-medium text-navy-950/50">Aukštas</p>
            <p className="font-semibold text-navy-950">
              {listing.floor ?? "—"}
            </p>
          </div>
        )}

        {isResidential && (
          <>
            <div>
              <p className="text-xs font-medium text-navy-950/50">
                Aukštų sk.
              </p>
              <p className="font-semibold text-navy-950">
                {listing.floors_total ?? "—"}
              </p>
            </div>

            <div>
              <p className="text-xs font-medium text-navy-950/50">Metai</p>
              <p className="font-semibold text-navy-950">
                {listing.year_built ?? "—"}
              </p>
            </div>

            {isApartment && (
              <div>
                <p className="text-xs font-medium text-navy-950/50">Liftas</p>
                <p className="font-semibold text-navy-950">
                  {yesNo(listing.has_elevator)}
                </p>
              </div>
            )}

            <div>
              <p className="text-xs font-medium text-navy-950/50">
                Renovuotas
              </p>
              <p className="font-semibold text-navy-950">
                {yesNo(listing.is_renovated)}
              </p>
            </div>

            <div>
              <p className="text-xs font-medium text-navy-950/50">
                Pastato tipas
              </p>
              <p className="font-semibold text-navy-950">
                {listing.building_type ?? "—"}
              </p>
            </div>

            <div>
              <p className="text-xs font-medium text-navy-950/50">
                Įrengimas
              </p>
              <p className="font-semibold text-navy-950">
                {listing.finishing_status ?? "—"}
              </p>
            </div>

            {isApartment && (
              <div>
                <p className="text-xs font-medium text-navy-950/50">
                  Langų orientacija
                </p>
                <p className="font-semibold text-navy-950">
                  {listing.window_orientation ?? "—"}
                </p>
              </div>
            )}

            <div>
              <p className="text-xs font-medium text-navy-950/50">
                Energinė klasė
              </p>
              <p className="font-semibold text-navy-950">
                {listing.energy_class ?? "—"}
              </p>
            </div>

            {listing.heating_types && listing.heating_types.length > 0 && (
              <div className="col-span-2">
                <p className="text-xs font-medium text-navy-950/50">
                  Šildymas
                </p>
                <p className="font-semibold text-navy-950">
                  {listing.heating_types.join(", ")}
                </p>
              </div>
            )}
          </>
        )}

        {isHouse && (
          <>
            <div>
              <p className="text-xs font-medium text-navy-950/50">
                Sklypo plotas
              </p>
              <p className="font-semibold text-navy-950">
                {listing.land_area_ares != null
                  ? `${listing.land_area_ares} a`
                  : "—"}
              </p>
            </div>

            <div>
              <p className="text-xs font-medium text-navy-950/50">
                Be sklypo
              </p>
              <p className="font-semibold text-navy-950">
                {yesNo(listing.sold_without_land)}
              </p>
            </div>

            <div>
              <p className="text-xs font-medium text-navy-950/50">
                Vandens telkinys
              </p>
              <p className="font-semibold text-navy-950">
                {listing.nearest_water_body
                  ? `${listing.nearest_water_body}${
                      listing.water_distance_m != null
                        ? ` (${listing.water_distance_m} m)`
                        : ""
                    }`
                  : "—"}
              </p>
            </div>

            <div>
              <p className="text-xs font-medium text-navy-950/50">
                Saulės elektrinė
              </p>
              <p className="font-semibold text-navy-950">
                {yesNo(listing.has_solar_panels)}
              </p>
            </div>

            {listing.water_source && listing.water_source.length > 0 && (
              <div className="col-span-2">
                <p className="text-xs font-medium text-navy-950/50">
                  Vanduo
                </p>
                <p className="font-semibold text-navy-950">
                  {listing.water_source.join(", ")}
                </p>
              </div>
            )}
          </>
        )}
        </div>
      </div>

      {isResidential && (
        <>
          <TagList title="Ypatybės" values={listing.features} editHref={editHref} anchor="ypatybes" />
          <TagList title="Papildomos patalpos" values={listing.extra_rooms} editHref={editHref} />
          <TagList title="Papildoma įranga" values={listing.amenities} editHref={editHref} />
          <TagList title="Apsauga" values={listing.security_features} editHref={editHref} />
        </>
      )}

      {listing.description && (
        <div className="card p-6">
          <div className="mb-2 flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-navy-950">Aprašymas</p>
            <EditLink href={editHref} />
          </div>
          <p className="whitespace-pre-wrap text-sm text-navy-950/70">
            {listing.description}
          </p>
        </div>
      )}
    </div>
  );
}
