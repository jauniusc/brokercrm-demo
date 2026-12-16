"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { archiveBuyerRequirement, deleteBuyerRequirement } from "./actions";
import { useRouter } from "next/navigation";
import { showToast } from "../toast";
import { ToastForm } from "../toast-form";
import { DeleteWithCodeButton } from "../delete-with-code-button";
import { BuyerRequirementModal } from "./buyer-requirement-modal";
import { RequirementAiBar } from "./requirement-ai-bar";
import { RequirementFoundModal } from "./requirement-found-modal";
import type { MatchListing } from "./matching";
import type { LinkOption } from "../tasks/task-constants";
import {
  PROPERTY_CATEGORIES,
  PROPERTY_CATEGORY_BY_VALUE,
  URGENCY_BY_VALUE,
  URGENCY_LEVELS,
} from "./requirement-constants";

export type BuyerRequirement = {
  id: string;
  title: string;
  client_id: string | null;
  is_shared: boolean;
  deal_type: string;
  property_main: string | null;
  property_subtypes: string[] | null;
  property_type: string | null;
  country: string | null;
  city: string | null;
  district: string | null;
  street: string | null;
  locations: string | null;
  comment: string | null;
  urgency: string | null;
  period_from: string | null;
  period_to: string | null;
  area_min: number | null;
  area_max: number | null;
  price_min: number | null;
  price_max: number | null;
  rooms: string | null;
  heating: string | null;
  finishing: string | null;
  building_type: string | null;
  status: string;
  matched_listing_id: string | null;
  commission_amount: number | null;
  closed_at: string | null;
};

const TABS = [
  { value: "active", label: "Ieško" },
  { value: "found", label: "Rasta" },
  { value: "archived", label: "Archyvas" },
] as const;

export function formatRange(rawMin: number | null, rawMax: number | null, unit: string) {
  const fmt = (n: number) => new Intl.NumberFormat("lt-LT").format(n);
  // "Nuo 0 €" says nothing, and an older row may still hold a stray
  // negative — both read as "no lower bound".
  const min = rawMin != null && rawMin > 0 ? rawMin : null;
  const max = rawMax != null && rawMax > 0 ? rawMax : null;
  if (min == null && max == null) return null;
  if (min != null && max != null) return `${fmt(min)}–${fmt(max)} ${unit}`;
  if (min != null) return `nuo ${fmt(min)} ${unit}`;
  return `iki ${fmt(max as number)} ${unit}`;
}

export function requirementPlace(req: {
  city: string | null;
  district: string | null;
  street: string | null;
  locations: string | null;
}) {
  return (
    [req.city, req.district, req.street].filter(Boolean).join(", ") || req.locations || null
  );
}

export function DealTypeBadge({ dealType }: { dealType: string }) {
  const rent = dealType === "nuoma";
  return (
    <span
      className={`inline-block rounded-md px-2 py-0.5 text-xs font-extrabold tracking-wide uppercase ${
        rent ? "bg-sky-100 text-sky-800" : "bg-emerald-100 text-emerald-800"
      }`}
    >
      {rent ? "Nuoma" : "Pardavimas"}
    </span>
  );
}

export function UrgencyBadge({ urgency }: { urgency: string | null }) {
  const level = URGENCY_BY_VALUE[urgency ?? "normal"];
  if (!level) return null;
  return (
    <span
      className="inline-block rounded-md px-2 py-0.5 text-[11px] font-semibold"
      style={{ backgroundColor: level.bg, color: level.color }}
    >
      {level.label}
    </span>
  );
}

// Hovering the "atitinka" badge drops a small list of the matching objects,
// each a link straight to it. A plain absolutely-positioned panel would be
// clipped by the table's overflow wrapper, so it is placed against the
// viewport instead.
function MatchesCell({ matches }: { matches: MatchListing[] }) {
  const [rect, setRect] = useState<DOMRect | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(
    () => () => {
      if (timer.current) clearTimeout(timer.current);
    },
    [],
  );

  if (matches.length === 0) {
    return <span className="text-xs text-navy-950/30">—</span>;
  }

  function open(target: HTMLElement) {
    if (timer.current) clearTimeout(timer.current);
    setRect(target.getBoundingClientRect());
  }

  // A short delay lets the cursor travel from the badge onto the panel.
  function scheduleClose() {
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setRect(null), 200);
  }

  return (
    <>
      <button
        type="button"
        onMouseEnter={(e) => open(e.currentTarget)}
        onMouseLeave={scheduleClose}
        onClick={(e) => open(e.currentTarget)}
        className="badge cursor-pointer bg-emerald-100 text-emerald-700"
      >
        {matches.length} atitinka
      </button>

      {rect && (
        <div
          onMouseEnter={() => timer.current && clearTimeout(timer.current)}
          onMouseLeave={scheduleClose}
          className="card fixed z-50 max-h-64 w-64 space-y-0.5 overflow-y-auto p-2 shadow-lg"
          style={{
            left: Math.max(8, Math.min(rect.left, window.innerWidth - 264)),
            top: Math.min(rect.bottom + 4, window.innerHeight - 40),
          }}
        >
          {matches.map((m) => (
            <Link
              key={m.id}
              href={`/dashboard/listings/${m.id}`}
              className="block truncate rounded px-1.5 py-1 text-xs text-navy-950 hover:bg-navy-50"
            >
              {m.title}
              {m.price != null && (
                <span className="text-navy-950/45">
                  {" "}
                  · {new Intl.NumberFormat("lt-LT").format(m.price)} €
                </span>
              )}
            </Link>
          ))}
        </div>
      )}
    </>
  );
}

export function BuyerRequirementsManager({
  requirements,
  clientById,
  clients,
  matchesByRequirement,
}: {
  requirements: BuyerRequirement[];
  clientById: Record<string, string>;
  clients: LinkOption[];
  matchesByRequirement: Record<string, MatchListing[]>;
}) {
  const router = useRouter();
  const [tab, setTab] = useState<"active" | "found" | "archived">("active");
  const [modal, setModal] = useState<{ requirement: BuyerRequirement | null } | null>(null);
  const [found, setFound] = useState<BuyerRequirement | null>(null);

  const [search, setSearch] = useState("");
  const [urgencyFilter, setUrgencyFilter] = useState<string[]>([]);
  const [categoryFilter, setCategoryFilter] = useState<string[]>([]);
  const [priceFrom, setPriceFrom] = useState("");
  const [priceTo, setPriceTo] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);

  const query = search.trim().toLowerCase();
  const from = priceFrom ? Number(priceFrom) : null;
  const to = priceTo ? Number(priceTo) : null;

  const filtered = requirements.filter((req) => {
    if (req.status !== tab) return false;

    if (query) {
      const haystack = [
        req.title,
        req.client_id ? clientById[req.client_id] : "",
        requirementPlace(req),
        req.comment,
        (req.property_subtypes ?? []).join(" "),
        req.property_main ? PROPERTY_CATEGORY_BY_VALUE[req.property_main]?.label : "",
      ]
        .filter(Boolean)
        .join(" ")
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    if (urgencyFilter.length > 0 && !urgencyFilter.includes(req.urgency ?? "normal")) return false;
    if (categoryFilter.length > 0 && !categoryFilter.includes(req.property_main ?? "")) return false;

    // The filter is a budget window: keep the requirements whose own range
    // overlaps it, not only the ones fully inside it.
    if (from != null && req.price_max != null && req.price_max < from) return false;
    if (to != null && req.price_min != null && req.price_min > to) return false;

    return true;
  });

  const countByStatus = (status: string) => requirements.filter((r) => r.status === status).length;
  const activeFilters =
    (query ? 1 : 0) +
    urgencyFilter.length +
    categoryFilter.length +
    (priceFrom ? 1 : 0) +
    (priceTo ? 1 : 0);

  function toggleIn(list: string[], value: string) {
    return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
  }

  function setStatus(req: BuyerRequirement, status: string, message: string) {
    const formData = new FormData();
    formData.set("id", req.id);
    formData.set("status", status);
    archiveBuyerRequirement(formData).then((result) => {
      if (result?.error) return showToast(result.error, "error");
      router.refresh();
      showToast(message);
    });
  }

  function rowActions(req: BuyerRequirement) {
    return (
      <div className="flex items-center gap-2">
        {req.status === "active" && (
          <button
            type="button"
            onClick={() => setFound(req)}
            className="text-xs font-medium text-emerald-700 hover:underline"
          >
            Rasta
          </button>
        )}
        <button
          type="button"
          onClick={() =>
            setStatus(
              req,
              req.status === "active" ? "archived" : "active",
              req.status === "active" ? "Perkelta į archyvą" : "Grąžinta į aktyvius",
            )
          }
          className="text-xs text-navy-950/50 hover:text-navy-950"
        >
          {req.status === "active" ? "Į archyvą" : "Atkurti"}
        </button>
        <ToastForm action={deleteBuyerRequirement} successMessage="Poreikis ištrintas">
          <input type="hidden" name="id" value={req.id} />
          <DeleteWithCodeButton
            confirmText="Bus negrįžtamai ištrintas šis kliento poreikis."
            confirmValue={req.title}
            className="text-xs text-red-600 hover:underline"
          >
            Ištrinti
          </DeleteWithCodeButton>
        </ToastForm>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      <RequirementAiBar />

      <div className="filter-bar justify-between">
        <div className="tab-group">
          {TABS.map((t) => (
            <button
              key={t.value}
              type="button"
              onClick={() => setTab(t.value)}
              className={`tab ${tab === t.value ? "tab-active" : ""}`}
            >
              {t.label} ({countByStatus(t.value)})
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Paieška…"
            className="h-9 w-44 rounded-lg border border-navy-900/10 bg-white px-3 text-sm text-navy-950 placeholder:text-navy-950/35 focus:border-navy-500 focus:ring-2 focus:ring-navy-500/15 focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setFiltersOpen((open) => !open)}
            className={`filter-btn ${activeFilters > 0 ? "font-semibold text-navy-950" : ""}`}
          >
            Filtrai{activeFilters > 0 ? ` (${activeFilters})` : ""}
          </button>
          <button type="button" onClick={() => setModal({ requirement: null })} className="btn-primary">
            + Naujas poreikis
          </button>
        </div>
      </div>

      {filtersOpen && (
        <div className="card space-y-3 p-3">
          <div>
            <p className="field-label">Skubumas</p>
            <div className="flex flex-wrap gap-1.5">
              {URGENCY_LEVELS.map((level) => {
                const on = urgencyFilter.includes(level.value);
                return (
                  <button
                    key={level.value}
                    type="button"
                    onClick={() => setUrgencyFilter((prev) => toggleIn(prev, level.value))}
                    style={
                      on
                        ? { backgroundColor: level.color, color: "#fff" }
                        : { backgroundColor: level.bg, color: level.color }
                    }
                    className="rounded-lg px-2.5 py-1.5 text-xs font-semibold"
                  >
                    {level.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <p className="field-label">NT tipas</p>
            <div className="flex flex-wrap gap-1.5">
              {PROPERTY_CATEGORIES.map((c) => {
                const on = categoryFilter.includes(c.value);
                return (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => setCategoryFilter((prev) => toggleIn(prev, c.value))}
                    className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                      on ? "bg-navy-900 text-white" : "bg-navy-50 text-navy-950/65 hover:bg-navy-100"
                    }`}
                  >
                    {c.icon} {c.label}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="flex flex-wrap items-end gap-3">
            <div>
              <p className="field-label">Kaina nuo (€)</p>
              <input
                type="number"
                min="0"
                value={priceFrom}
                onChange={(e) => setPriceFrom(e.target.value)}
                className="field-input w-32"
              />
            </div>
            <div>
              <p className="field-label">Kaina iki (€)</p>
              <input
                type="number"
                min="0"
                value={priceTo}
                onChange={(e) => setPriceTo(e.target.value)}
                className="field-input w-32"
              />
            </div>
            {activeFilters > 0 && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setUrgencyFilter([]);
                  setCategoryFilter([]);
                  setPriceFrom("");
                  setPriceTo("");
                }}
                className="filter-btn"
              >
                Išvalyti
              </button>
            )}
          </div>
        </div>
      )}

      {/* Cards on phones, tablets and laptops — the table needs ~820px of its own, which the page only has from xl up (beside the sidebar). */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:hidden">
        {filtered.map((req) => {
          const category = req.property_main ? PROPERTY_CATEGORY_BY_VALUE[req.property_main] : null;
          const facts = [
            req.client_id ? clientById[req.client_id] : null,
            category ? `${category.icon} ${category.label}` : null,
            requirementPlace(req),
            formatRange(req.area_min, req.area_max, "m²"),
            formatRange(req.price_min, req.price_max, "€"),
          ].filter(Boolean);

          return (
            <div key={req.id} className="card p-4">
              <Link href={`/dashboard/buyer-requirements/${req.id}`} className="block">
                <span className="block truncate text-sm font-semibold text-navy-950">{req.title}</span>
                <span className="mt-1.5 flex flex-wrap items-center gap-1.5">
                  <DealTypeBadge dealType={req.deal_type} />
                  <UrgencyBadge urgency={req.urgency} />
                </span>
                {facts.length > 0 && (
                  <span className="mt-2 block text-xs leading-relaxed text-navy-950/60">
                    {facts.join(" · ")}
                  </span>
                )}
              </Link>

              <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-navy-900/[0.06] pt-3">
                <MatchesCell matches={matchesByRequirement[req.id] ?? []} />
                {rowActions(req)}
              </div>
            </div>
          );
        })}

        {filtered.length === 0 && (
          <p className="card p-4 text-sm text-navy-950/40 sm:col-span-2">Poreikių nerasta.</p>
        )}
      </div>

      <div className="card hidden overflow-x-auto p-0 xl:block">
        <table className="w-full min-w-[820px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-navy-900/[0.08] text-left text-xs font-medium text-navy-950/50">
              <th className="px-3 py-2">Poreikis</th>
              <th className="px-3 py-2">Kontaktas</th>
              <th className="px-3 py-2">Ko ieško</th>
              <th className="px-3 py-2">Vieta</th>
              <th className="px-3 py-2">Kaina</th>
              <th className="px-3 py-2">Skubumas</th>
              <th className="px-3 py-2">Atitinka</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {filtered.map((req) => {
              const category = req.property_main ? PROPERTY_CATEGORY_BY_VALUE[req.property_main] : null;
              return (
                <tr
                  key={req.id}
                  onClick={() => router.push(`/dashboard/buyer-requirements/${req.id}`)}
                  className="cursor-pointer border-b border-navy-900/[0.06] hover:bg-navy-50/60"
                >
                  <td className="px-3 py-2">
                    <p className="truncate font-medium text-navy-950">{req.title}</p>
                    <DealTypeBadge dealType={req.deal_type} />
                  </td>
                  <td className="px-3 py-2 text-navy-950/70">
                    {req.client_id ? (clientById[req.client_id] ?? "—") : "—"}
                  </td>
                  <td className="px-3 py-2 text-navy-950/70">
                    {category ? (
                      <>
                        <span className="block truncate">
                          {category.icon} {category.label}
                        </span>
                        {(req.property_subtypes ?? []).length > 0 && (
                          <span className="block truncate text-xs text-navy-950/45">
                            {(req.property_subtypes ?? []).join(", ")}
                          </span>
                        )}
                      </>
                    ) : (
                      "—"
                    )}
                  </td>
                  <td className="max-w-[160px] truncate px-3 py-2 text-navy-950/60">
                    {requirementPlace(req) ?? "—"}
                  </td>
                  <td className="px-3 py-2 text-navy-950/60">
                    {formatRange(req.price_min, req.price_max, "€") ?? "—"}
                  </td>
                  <td className="px-3 py-2">
                    <UrgencyBadge urgency={req.urgency} />
                  </td>
                  <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                    <MatchesCell matches={matchesByRequirement[req.id] ?? []} />
                  </td>
                  <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                    {rowActions(req)}
                  </td>
                </tr>
              );
            })}

            {filtered.length === 0 && (
              <tr>
                <td colSpan={8} className="p-4 text-sm text-navy-950/40">
                  Poreikių nerasta.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {modal && (
        <BuyerRequirementModal
          requirement={modal.requirement}
          clients={clients}
          onClose={() => setModal(null)}
        />
      )}

      {found && (
        <RequirementFoundModal
          requirementId={found.id}
          title={found.title}
          matches={matchesByRequirement[found.id] ?? []}
          onClose={() => setFound(null)}
        />
      )}
    </div>
  );
}
