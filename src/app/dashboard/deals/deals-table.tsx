"use client";

import { useState } from "react";
import { deleteDeal } from "./actions";
import { DeleteWithCodeButton } from "../delete-with-code-button";
import { ToastForm } from "../toast-form";
import { DealModal, DEAL_TYPE_LABELS, type Deal, type DealListingOption } from "./deal-modal";
import type { LinkOption } from "../tasks/task-constants";

function formatMoney(n: number | null) {
  if (n == null) return "—";
  return `${Number(n).toLocaleString("lt-LT")} €`;
}

// Rent deals record the monthly rent, not a sale price.
function formatPrice(deal: Deal) {
  const price = formatMoney(deal.final_price);
  return deal.deal_type === "rent" && deal.final_price != null ? `${price} / mėn.` : price;
}

const DEAL_TYPE_BADGE_CLASSES: Record<string, string> = {
  sale: "bg-navy-100 text-navy-800",
  rent: "bg-teal-100 text-teal-700",
};

export function DealsTable({
  deals,
  listingTitleById,
  clientNameById,
  listings,
  clients,
  currentUserId,
}: {
  deals: Deal[];
  listingTitleById: Record<string, string>;
  clientNameById: Record<string, string>;
  listings: DealListingOption[];
  clients: LinkOption[];
  currentUserId: string;
}) {
  const [editingDeal, setEditingDeal] = useState<Deal | null>(null);

  return (
    <>
      {/* Ten columns need ~880px to stay readable — more than the page has
          below xl beside the sidebar — so until then each deal is a card. */}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 xl:hidden">
        {deals.map((deal) => {
          const isOwn = deal.created_by === currentUserId;
          const detail = [
            { label: "Investicijos", value: formatMoney(deal.investment_amount) },
            { label: "Adm. mokestis", value: formatMoney(deal.admin_fee_amount) },
            { label: "Išlaidos", value: formatMoney(deal.expenses_amount), className: "text-red-600" },
          ].filter((d) => d.value !== "—");

          return (
            <div key={deal.id} className="card p-4">
              <button
                type="button"
                onClick={() => isOwn && setEditingDeal(deal)}
                disabled={!isOwn}
                className="block w-full text-left disabled:cursor-default"
              >
                <div className="flex items-start justify-between gap-3">
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold text-navy-950">
                      {deal.listing_id ? (listingTitleById[deal.listing_id] ?? "Be objekto") : "Be objekto"}
                    </span>
                    <span className="mt-0.5 block truncate text-xs text-navy-950/55">
                      {deal.client_id ? (clientNameById[deal.client_id] ?? "—") : "Klientas nenurodytas"}
                    </span>
                  </span>
                  <span className="flex shrink-0 flex-col items-end gap-1">
                    <span className={`badge ${DEAL_TYPE_BADGE_CLASSES[deal.deal_type]}`}>
                      {DEAL_TYPE_LABELS[deal.deal_type]}
                    </span>
                    <span className="text-xs whitespace-nowrap text-navy-950/45">{deal.deal_date}</span>
                  </span>
                </div>

                <div className="mt-3 flex flex-wrap items-baseline gap-x-4 gap-y-1">
                  <span className="text-base font-bold text-navy-950">{formatPrice(deal)}</span>
                  <span className="text-sm font-semibold text-emerald-700">
                    Komisas {formatMoney(deal.commission_amount)}
                  </span>
                </div>

                {detail.length > 0 && (
                  <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 border-t border-navy-900/[0.06] pt-2.5 text-xs text-navy-950/60">
                    {detail.map((d) => (
                      <span key={d.label}>
                        {d.label}: <span className={d.className}>{d.value}</span>
                      </span>
                    ))}
                  </div>
                )}
              </button>

              {isOwn && (
                <ToastForm
                  action={deleteDeal}
                  successMessage="Sandoris ištrintas"
                  className="mt-3 flex justify-end border-t border-navy-900/[0.06] pt-3"
                >
                  <input type="hidden" name="id" value={deal.id} />
                  <DeleteWithCodeButton
                    confirmText="Bus negrįžtamai ištrintas šis sandoris."
                    confirmValue={deal.deal_date}
                    className="text-xs text-red-600 hover:underline"
                  >
                    Ištrinti
                  </DeleteWithCodeButton>
                </ToastForm>
              )}
            </div>
          );
        })}

        {deals.length === 0 && (
          <p className="card p-4 text-sm text-navy-950/40 sm:col-span-2">Sandorių dar nėra.</p>
        )}
      </div>

      <div className="card hidden overflow-x-auto p-0 xl:block">
        <table className="w-full min-w-[880px] border-collapse text-sm">
          <thead>
            <tr className="border-b border-navy-900/[0.08] text-left text-xs font-medium text-navy-950/50">
              <th className="px-3 py-2">Data</th>
              <th className="px-3 py-2">Tipas</th>
              <th className="px-3 py-2">NT objektas</th>
              <th className="px-3 py-2">Klientas</th>
              <th className="px-3 py-2">Kaina</th>
              <th className="px-3 py-2">Komisas</th>
              <th className="px-3 py-2">Investicijos</th>
              <th className="px-3 py-2">Adm. mokestis</th>
              <th className="px-3 py-2">Išlaidos</th>
              <th className="px-3 py-2" />
            </tr>
          </thead>
          <tbody>
            {deals.map((deal) => {
              const isOwn = deal.created_by === currentUserId;
              return (
                <tr
                  key={deal.id}
                  onClick={() => isOwn && setEditingDeal(deal)}
                  title={isOwn ? "Spausk, kad redaguotum" : undefined}
                  className={`border-b border-navy-900/[0.06] ${isOwn ? "cursor-pointer hover:bg-navy-50/60" : ""}`}
                >
                  <td className="px-3 py-2 whitespace-nowrap text-navy-950/70">{deal.deal_date}</td>
                  <td className="px-3 py-2 whitespace-nowrap">
                    <span className={`badge ${DEAL_TYPE_BADGE_CLASSES[deal.deal_type]}`}>
                      {DEAL_TYPE_LABELS[deal.deal_type]}
                    </span>
                  </td>
                  <td className="px-3 py-2 truncate text-navy-950">
                    {deal.listing_id ? (listingTitleById[deal.listing_id] ?? "—") : "—"}
                  </td>
                  <td className="px-3 py-2 truncate text-navy-950/70">
                    {deal.client_id ? (clientNameById[deal.client_id] ?? "—") : "—"}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap font-medium text-navy-950">
                    {formatPrice(deal)}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-emerald-700">
                    {formatMoney(deal.commission_amount)}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-navy-950/70">
                    {formatMoney(deal.investment_amount)}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-navy-950/70">
                    {formatMoney(deal.admin_fee_amount)}
                  </td>
                  <td className="px-3 py-2 whitespace-nowrap text-red-600">
                    {formatMoney(deal.expenses_amount)}
                  </td>
                  <td className="px-3 py-2" onClick={(e) => e.stopPropagation()}>
                    {isOwn && (
                      <ToastForm action={deleteDeal} successMessage="Sandoris ištrintas">
                        <input type="hidden" name="id" value={deal.id} />
                        <DeleteWithCodeButton
                          confirmText="Bus negrįžtamai ištrintas šis sandoris."
                          confirmValue={deal.deal_date}
                          className="text-xs text-red-600 hover:underline"
                        >
                          Ištrinti
                        </DeleteWithCodeButton>
                      </ToastForm>
                    )}
                  </td>
                </tr>
              );
            })}

            {deals.length === 0 && (
              <tr>
                <td colSpan={10} className="p-4 text-sm text-navy-950/40">
                  Sandorių dar nėra.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {editingDeal && (
        <DealModal
          deal={editingDeal}
          listings={listings}
          clients={clients}
          onClose={() => setEditingDeal(null)}
        />
      )}
    </>
  );
}
