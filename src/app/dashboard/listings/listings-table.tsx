"use client";

import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Select } from "@/app/dashboard/select";
import { DEAL_TYPES, LISTING_PROPERTY_TYPES, LISTING_STATUSES } from "./listing-constants";
import { useEscapeKey } from "../use-escape-key";

const LIST_PAGE_SIZE = 150;

export type ListingRow = {
  id: string;
  title: string;
  location: string | null;
  deal_type: string | null;
  property_type: string;
  status: string;
  price: number | null;
  area_sqm: number | null;
  rooms: number | null;
  floors_total: number | null;
  updated_at: string | null;
  created_by: string | null;
  creatorLabel: string | null;
  thumbnail: string | null;
  distanceKm: number | null;
};

const PROPERTY_TYPE_LABELS = Object.fromEntries(
  LISTING_PROPERTY_TYPES.map((t) => [t.value, t.label]),
);

const STATUS_LABELS = Object.fromEntries(LISTING_STATUSES.map((s) => [s.value, s.label]));

const STATUS_STYLES: Record<string, string> = {
  active: "bg-green-100 text-green-700",
  paused: "bg-navy-100 text-navy-600",
  reserved: "bg-amber-100 text-amber-700",
  sold: "bg-navy-950/10 text-navy-950/60",
  rented: "bg-teal-100 text-teal-700",
  archived: "bg-red-50 text-red-600",
};

// The tabs across the top, in the order a broker works them. "Komercinis
// turtas" is a property type rather than a status, so it gets its own key.
const TABS = [
  { key: "all", label: "Visi" },
  { key: "active", label: "Aktyvus" },
  { key: "reserved", label: "Rezervuotas" },
  { key: "sold", label: "Parduotas" },
  { key: "rented", label: "Išnuomotas" },
  { key: "paused", label: "Pristabdytas" },
  { key: "archived", label: "Archyvas" },
  { key: "commercial", label: "Komercinis turtas" },
] as const;

type TabKey = (typeof TABS)[number]["key"];

function matchesTab(row: ListingRow, tab: TabKey) {
  if (tab === "all") return row.status !== "archived";
  if (tab === "commercial") return row.property_type === "commercial" && row.status !== "archived";
  return row.status === tab;
}

const nf = new Intl.NumberFormat("lt-LT");
const number = (value: number | null) => (value == null ? "" : nf.format(Math.round(value * 100) / 100));

type Range = { from: string; to: string };
const EMPTY_RANGE: Range = { from: "", to: "" };

function inRange(value: number | null, range: Range) {
  const from = range.from ? Number(range.from) : null;
  const to = range.to ? Number(range.to) : null;
  if (from == null && to == null) return true;
  if (value == null) return false;
  if (from != null && value < from) return false;
  if (to != null && value > to) return false;
  return true;
}

function RangeCell({ value, onChange }: { value: Range; onChange: (next: Range) => void }) {
  return (
    <div className="space-y-1">
      <input
        type="number"
        min="0"
        value={value.from}
        onChange={(e) => onChange({ ...value, from: e.target.value })}
        placeholder="nuo"
        className="h-8 w-full min-w-0 rounded-md border border-navy-900/10 bg-white px-2 text-xs text-navy-950 placeholder:text-navy-950/35 focus:border-navy-500 focus:outline-none"
      />
      <input
        type="number"
        min="0"
        value={value.to}
        onChange={(e) => onChange({ ...value, to: e.target.value })}
        placeholder="iki"
        className="h-8 w-full min-w-0 rounded-md border border-navy-900/10 bg-white px-2 text-xs text-navy-950 placeholder:text-navy-950/35 focus:border-navy-500 focus:outline-none"
      />
    </div>
  );
}

/**
 * Every object in one dense table: the tabs count what's in each state and
 * the row under the headings filters each column on its own — a text match
 * on the place, a from/to on anything numeric.
 */
export function ListingsTable({ rows }: { rows: ListingRow[] }) {
  const router = useRouter();
  const [tab, setTab] = useState<TabKey>("all");
  const [place, setPlace] = useState("");
  const [deal, setDeal] = useState("");
  const [type, setType] = useState("");
  const [broker, setBroker] = useState("");
  const [area, setArea] = useState<Range>(EMPTY_RANGE);
  const [floors, setFloors] = useState<Range>(EMPTY_RANGE);
  const [roomCount, setRoomCount] = useState<Range>(EMPTY_RANGE);
  const [price, setPrice] = useState<Range>(EMPTY_RANGE);
  const [pricePerSqm, setPricePerSqm] = useState<Range>(EMPTY_RANGE);
  const [preview, setPreview] = useState<ListingRow | null>(null);
  // Long lists render in steps — rows and phone cards for every object at
  // once slowed filtering down.
  const [visibleCount, setVisibleCount] = useState(LIST_PAGE_SIZE);
  useEscapeKey(() => setPreview(null), preview !== null);

  const brokers = useMemo(() => {
    const byId = new Map<string, string>();
    for (const row of rows) {
      if (row.created_by && row.creatorLabel) byId.set(row.created_by, row.creatorLabel);
    }
    return Array.from(byId, ([id, label]) => ({ id, label })).sort((a, b) =>
      a.label.localeCompare(b.label),
    );
  }, [rows]);

  const perSqm = (row: ListingRow) =>
    row.price != null && row.area_sqm ? Number(row.price) / Number(row.area_sqm) : null;

  const filtered = rows.filter((row) => {
    if (!matchesTab(row, tab)) return false;

    if (place.trim()) {
      const haystack = `${row.title} ${row.location ?? ""}`.toLowerCase();
      if (!haystack.includes(place.trim().toLowerCase())) return false;
    }
    if (deal && (row.deal_type ?? "") !== deal) return false;
    if (type && row.property_type !== type) return false;
    if (broker && row.created_by !== broker) return false;
    if (!inRange(row.area_sqm, area)) return false;
    if (!inRange(row.floors_total, floors)) return false;
    if (!inRange(row.rooms, roomCount)) return false;
    if (!inRange(row.price, price)) return false;
    if (!inRange(perSqm(row), pricePerSqm)) return false;

    return true;
  });

  const shown = filtered.slice(0, visibleCount);
  const hiddenCount = filtered.length - shown.length;

  const activeFilters =
    (place ? 1 : 0) +
    (deal ? 1 : 0) +
    (type ? 1 : 0) +
    (broker ? 1 : 0) +
    [area, floors, roomCount, price, pricePerSqm].filter((r) => r.from || r.to).length;

  function clearFilters() {
    setPlace("");
    setDeal("");
    setType("");
    setBroker("");
    setArea(EMPTY_RANGE);
    setFloors(EMPTY_RANGE);
    setRoomCount(EMPTY_RANGE);
    setPrice(EMPTY_RANGE);
    setPricePerSqm(EMPTY_RANGE);
  }

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <div className="tab-group flex-wrap">
          {TABS.map((t) => {
            const count = rows.filter((row) => matchesTab(row, t.key)).length;
            return (
              <button
                key={t.key}
                type="button"
                onClick={() => setTab(t.key)}
                className={`tab ${tab === t.key ? "tab-active" : ""}`}
              >
                {t.label}
                <span
                  className={`ml-1.5 rounded px-1.5 py-0.5 text-[11px] font-semibold ${
                    tab === t.key ? "bg-white/15 text-white" : "bg-navy-900/[0.06] text-navy-950/55"
                  }`}
                >
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        {activeFilters > 0 && (
          <button type="button" onClick={clearFilters} className="filter-btn-ghost">
            Išvalyti filtrus ({activeFilters})
          </button>
        )}

        <span className="ml-auto text-xs text-navy-950/45">Rodoma: {filtered.length}</span>
      </div>

      {/* Phones get the same data as cards — a 15-column table can't be
          made readable at 390px, and sideways scrolling is worse. */}
      <div className="space-y-2 lg:hidden">
        <input
          type="search"
          value={place}
          onChange={(e) => setPlace(e.target.value)}
          placeholder="Ieškoti pagal vietą ar pavadinimą"
          className="field-input"
        />
        {shown.map((row) => (
          <Link key={row.id} href={`/dashboard/listings/${row.id}`} className="card flex gap-3 p-3">
            <span className="h-16 w-20 shrink-0 overflow-hidden rounded-lg bg-navy-100">
              {row.thumbnail && (
                // eslint-disable-next-line @next/next/no-img-element -- signed URL
                <img src={row.thumbnail} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
              )}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-medium text-navy-950">
                {row.location || row.title}
              </span>
              <span className="mt-0.5 block text-xs text-navy-950/55">
                {[
                  row.deal_type,
                  PROPERTY_TYPE_LABELS[row.property_type] ?? row.property_type,
                  row.area_sqm ? `${number(row.area_sqm)} m²` : null,
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
              <span className="mt-1 flex items-center gap-2">
                <span className="text-sm font-semibold text-navy-950">
                  {row.price != null ? `${nf.format(row.price)} €` : "—"}
                </span>
                <span className={`badge ${STATUS_STYLES[row.status] ?? ""}`}>
                  {STATUS_LABELS[row.status] ?? row.status}
                </span>
              </span>
            </span>
          </Link>
        ))}
        {filtered.length === 0 && (
          <p className="card p-4 text-sm text-navy-950/45">
            {rows.length === 0
            ? "Objektų dar nėra. Pridėk pirmą mygtuku „+ Naujas objektas“."
            : "Objektų pagal šiuos filtrus nerasta."}
          </p>
        )}
      </div>

      <div className="card hidden overflow-x-auto p-0 lg:block">
        <table className="w-full border-collapse text-sm">
          <thead>
            <tr className="border-b border-navy-900/[0.08] text-left text-xs font-medium text-navy-950/50">
              <th className="w-[72px] px-2 py-2" />
              <th className="w-[84px] px-2 py-2">Nuotrauka</th>
              <th className="px-2 py-2">Vieta</th>
              <th className="w-[110px] px-2 py-2">Operacija</th>
              <th className="w-[120px] px-2 py-2">Objekto tipas</th>
              <th className="w-[92px] px-2 py-2">Plotas</th>
              <th className="w-[88px] px-2 py-2">Aukštų sk.</th>
              <th className="w-[96px] px-2 py-2">Kambarių sk.</th>
              <th className="w-[110px] px-2 py-2">Kaina</th>
              <th className="w-[104px] px-2 py-2">m² kaina</th>
              <th className="w-[112px] px-2 py-2">Redaguota</th>
              <th className="w-[150px] px-2 py-2">Vartotojas</th>
            </tr>

            <tr className="border-b border-navy-900/[0.08] align-top">
              <td className="px-2 py-2" />
              <td className="px-2 py-2" />
              <td className="px-2 py-2">
                <input
                  type="search"
                  value={place}
                  onChange={(e) => setPlace(e.target.value)}
                  placeholder="Adresas, gatvė, miestas…"
                  className="h-8 w-full rounded-md border border-navy-900/10 bg-white px-2 text-xs text-navy-950 placeholder:text-navy-950/35 focus:border-navy-500 focus:outline-none"
                />
              </td>
              <td className="px-2 py-2">
                <Select
                  value={deal}
                  onChange={(e) => setDeal(e.target.value)}
                  className="h-8 w-full rounded-md border border-navy-900/10 bg-white px-2 text-xs"
                >
                  <option value="">…</option>
                  {DEAL_TYPES.map((d) => (
                    <option key={d} value={d}>
                      {d}
                    </option>
                  ))}
                </Select>
              </td>
              <td className="px-2 py-2">
                <Select
                  value={type}
                  onChange={(e) => setType(e.target.value)}
                  className="h-8 w-full rounded-md border border-navy-900/10 bg-white px-2 text-xs"
                >
                  <option value="">…</option>
                  {LISTING_PROPERTY_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>
                      {t.label}
                    </option>
                  ))}
                </Select>
              </td>
              <td className="px-2 py-2">
                <RangeCell value={area} onChange={setArea} />
              </td>
              <td className="px-2 py-2">
                <RangeCell value={floors} onChange={setFloors} />
              </td>
              <td className="px-2 py-2">
                <RangeCell value={roomCount} onChange={setRoomCount} />
              </td>
              <td className="px-2 py-2">
                <RangeCell value={price} onChange={setPrice} />
              </td>
              <td className="px-2 py-2">
                <RangeCell value={pricePerSqm} onChange={setPricePerSqm} />
              </td>
              <td className="px-2 py-2" />
              <td className="px-2 py-2">
                <Select
                  value={broker}
                  onChange={(e) => setBroker(e.target.value)}
                  className="h-8 w-full rounded-md border border-navy-900/10 bg-white px-2 text-xs"
                >
                  <option value="">…</option>
                  {brokers.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.label}
                    </option>
                  ))}
                </Select>
              </td>
            </tr>
          </thead>

          <tbody>
            {shown.map((row) => (
              <tr
                key={row.id}
                onClick={() => router.push(`/dashboard/listings/${row.id}`)}
                className="cursor-pointer border-b border-navy-900/[0.06] hover:bg-navy-50/60"
              >
                <td className="px-2 py-1.5" onClick={(e) => e.stopPropagation()}>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => setPreview(row)}
                      title="Greita peržiūra"
                      className="rounded-md px-1.5 py-1 text-navy-950/40 hover:bg-navy-100 hover:text-navy-950"
                    >
                      👁
                    </button>
                    <a
                      href={`/dashboard/listings/${row.id}`}
                      target="_blank"
                      rel="noopener noreferrer"
                      title="Atidaryti naujame lange"
                      className="rounded-md px-1.5 py-1 text-navy-950/40 hover:bg-navy-100 hover:text-navy-950"
                    >
                      ↗
                    </a>
                  </div>
                </td>
                <td className="px-2 py-1.5">
                  <span className="block h-11 w-16 overflow-hidden rounded-md bg-navy-100">
                    {row.thumbnail && (
                      // eslint-disable-next-line @next/next/no-img-element -- signed URL
                      <img src={row.thumbnail} alt="" loading="lazy" decoding="async" className="h-full w-full object-cover" />
                    )}
                  </span>
                </td>
                <td className="px-2 py-1.5">
                  <span className="block truncate font-medium text-navy-950">
                    {row.location || row.title}
                  </span>
                  <span className="flex items-center gap-1.5">
                    <span className={`badge ${STATUS_STYLES[row.status] ?? ""}`}>
                      {STATUS_LABELS[row.status] ?? row.status}
                    </span>
                    {row.distanceKm != null && (
                      <span className="text-[11px] text-navy-950/45">
                        {row.distanceKm < 1
                          ? `${Math.round(row.distanceKm * 1000)} m`
                          : `${row.distanceKm.toFixed(1)} km`}
                      </span>
                    )}
                  </span>
                </td>
                <td className="px-2 py-1.5 text-navy-950/70">{row.deal_type ?? "—"}</td>
                <td className="px-2 py-1.5">
                  <span className="rounded-md bg-navy-50 px-2 py-0.5 text-xs text-navy-950/70">
                    {PROPERTY_TYPE_LABELS[row.property_type] ?? row.property_type}
                  </span>
                </td>
                <td className="px-2 py-1.5 text-navy-950/70">{number(row.area_sqm) || "—"}</td>
                <td className="px-2 py-1.5 text-navy-950/70">{row.floors_total ?? ""}</td>
                <td className="px-2 py-1.5 text-navy-950/70">{row.rooms ?? ""}</td>
                <td className="px-2 py-1.5 text-right font-medium text-navy-950">
                  {row.price != null ? nf.format(row.price) : "—"}
                </td>
                <td className="px-2 py-1.5 text-right text-navy-950/60">
                  {perSqm(row) != null ? nf.format(Math.round(perSqm(row) as number)) : "—"}
                </td>
                <td className="px-2 py-1.5 whitespace-nowrap text-navy-950/50">
                  {row.updated_at ? row.updated_at.slice(0, 10) : "—"}
                </td>
                <td className="px-2 py-1.5">
                  <span className="block truncate text-xs text-navy-950/60">
                    {row.creatorLabel ?? "—"}
                  </span>
                </td>
              </tr>
            ))}

            {filtered.length === 0 && (
              <tr>
                <td colSpan={12} className="p-6 text-center text-sm text-navy-950/45">
                  {rows.length === 0
            ? "Objektų dar nėra. Pridėk pirmą mygtuku „+ Naujas objektas“."
            : "Objektų pagal šiuos filtrus nerasta."}
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {hiddenCount > 0 && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={() => setVisibleCount((n) => n + LIST_PAGE_SIZE)}
            className="btn-secondary btn-sm"
          >
            Rodyti daugiau ({hiddenCount})
          </button>
        </div>
      )}

      {preview && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="absolute inset-0" onClick={() => setPreview(null)} />
          <div className="card relative z-10 w-full max-w-md overflow-hidden p-0">
            {preview.thumbnail && (
              // eslint-disable-next-line @next/next/no-img-element -- signed URL
              <img src={preview.thumbnail} alt="" className="h-48 w-full object-cover" />
            )}
            <div className="space-y-2 p-4">
              <p className="text-sm font-semibold text-navy-950">{preview.title}</p>
              {preview.location && <p className="text-xs text-navy-950/55">{preview.location}</p>}
              <div className="grid grid-cols-2 gap-2 text-xs text-navy-950/70">
                <p>Kaina: {preview.price != null ? `${nf.format(preview.price)} €` : "—"}</p>
                <p>Plotas: {number(preview.area_sqm) || "—"} m²</p>
                <p>Kambarių: {preview.rooms ?? "—"}</p>
                <p>Aukštų: {preview.floors_total ?? "—"}</p>
              </div>
              <div className="flex justify-end gap-2 pt-1">
                <button type="button" onClick={() => setPreview(null)} className="btn-secondary btn-sm">
                  Uždaryti
                </button>
                <Link href={`/dashboard/listings/${preview.id}`} className="btn-primary btn-sm">
                  Atidaryti
                </Link>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
