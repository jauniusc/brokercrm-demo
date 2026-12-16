"use client";

import { Select } from "@/app/dashboard/select";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createDeal, updateDeal } from "./actions";
import { showToast } from "../toast";
import type { LinkOption } from "../tasks/task-constants";
import { useDirtyClose } from "../use-dirty-close";
import { useEscapeKey } from "../use-escape-key";

export type DealType = "sale" | "rent";

export const DEAL_TYPE_LABELS: Record<DealType, string> = {
  sale: "Pardavimas",
  rent: "Nuoma",
};

export type Deal = {
  id: string;
  listing_id: string | null;
  client_id: string | null;
  deal_type: DealType;
  final_price: number | null;
  commission_amount: number | null;
  investment_amount: number | null;
  admin_fee_amount: number | null;
  expenses_amount: number | null;
  deal_date: string;
  notes: string | null;
  created_by: string | null;
};

// A listing offered in the deal picker, with the kind of deal it's
// advertised for, so choosing it presets sale vs rent.
export type DealListingOption = LinkOption & { dealType: DealType };

// The browser's own calendar date — toISOString() would give the UTC date,
// which between midnight and 3 a.m. in Lithuania is still yesterday.
function todayLocalDate() {
  const now = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function DealModal({
  deal,
  defaultListingId,
  defaultDealType = "sale",
  listings,
  clients,
  onClose,
}: {
  deal?: Deal | null;
  defaultListingId?: string;
  defaultDealType?: DealType;
  listings: DealListingOption[];
  clients: LinkOption[];
  onClose: () => void;
}) {
  const router = useRouter();
  const { onInput, requestClose } = useDirtyClose(onClose);
  useEscapeKey(requestClose);
  const isEdit = !!deal;
  const submittingRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [dealType, setDealType] = useState<DealType>(deal?.deal_type ?? defaultDealType);
  const isRent = dealType === "rent";

  // Commission can be typed in euros or as a percentage of the price. The
  // percentage is only a calculator — the deal still stores euros.
  const [commissionMode, setCommissionMode] = useState<"eur" | "percent">("eur");
  const [finalPrice, setFinalPrice] = useState(deal?.final_price != null ? String(deal.final_price) : "");
  const [commissionPercent, setCommissionPercent] = useState("");
  const price = Number(finalPrice);
  const percent = Number(commissionPercent.replace(",", "."));
  const percentAmount =
    finalPrice && commissionPercent && Number.isFinite(price) && Number.isFinite(percent)
      ? Math.round(price * percent) / 100
      : null;

  async function handleSubmit(formData: FormData) {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      const result = isEdit ? await updateDeal(formData) : await createDeal(formData);

      // Refused (e.g. the listing is already closed): keep the modal open.
      if (result?.error) {
        showToast(result.error, "error");
        return;
      }

      showToast(isEdit ? "Sandoris atnaujintas" : "Sandoris užregistruotas");
      router.refresh();
      onClose();
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  const effectiveListingId = deal?.listing_id ?? defaultListingId;
  const closedStatusLabel = isRent ? "išnuomotas" : "parduotas";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="absolute inset-0" onClick={requestClose} />

      <form
        action={handleSubmit}
        onInput={onInput}
        className="card relative z-10 w-full max-w-md space-y-4 p-6 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold text-navy-950">
            {isEdit ? "Redaguoti sandorį" : "Naujas sandoris"}
          </p>
          <button
            aria-label="Uždaryti"
            type="button"
            onClick={onClose}
            className="rounded-full px-2 py-1 text-sm text-navy-950/40 hover:bg-navy-50"
          >
            ✕
          </button>
        </div>

        {isEdit && <input type="hidden" name="id" value={deal.id} />}
        <input type="hidden" name="deal_type" value={dealType} />

        <div>
          <label className="field-label">Sandorio tipas</label>
          <div className="flex gap-4 text-sm text-navy-950/80">
            {(["sale", "rent"] as const).map((type) => (
              <label key={type} className="flex items-center gap-1.5">
                <input
                  type="radio"
                  checked={dealType === type}
                  onChange={() => setDealType(type)}
                  className="h-3.5 w-3.5"
                />
                {DEAL_TYPE_LABELS[type]}
              </label>
            ))}
          </div>
        </div>

        {effectiveListingId ? (
          <>
            <input type="hidden" name="listing_id" value={effectiveListingId} />
            {!isEdit && (
              <p className="rounded-lg bg-navy-50 px-3 py-2 text-xs text-navy-950/60">
                Užregistravus sandorį objektas bus pažymėtas kaip {closedStatusLabel}.
              </p>
            )}
          </>
        ) : (
          <div>
            <label className="field-label">NT objektas (nebūtina)</label>
            <Select
              name="listing_id"
              onChange={(e) => {
                const option = listings.find((l) => l.id === e.target.value);
                if (option) setDealType(option.dealType);
              }}
              className="field-input"
            >
              <option value="">—</option>
              {listings.map((l) => (
                <option key={l.id} value={l.id}>
                  {l.label}
                </option>
              ))}
            </Select>
            <p className="mt-1 text-xs text-navy-950/50">
              Rodomi tik objektai, kurie dar neparduoti ir neišnuomoti. Pasirinktas objektas bus
              pažymėtas kaip {closedStatusLabel}.
            </p>
          </div>
        )}

        <div>
          <label className="field-label">{isRent ? "Nuomininkas (nebūtina)" : "Pirkėjas (nebūtina)"}</label>
          <Select name="client_id" defaultValue={deal?.client_id ?? ""} className="field-input">
            <option value="">—</option>
            {clients.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <label className="field-label">Sandorio data</label>
          <input
            type="date"
            name="deal_date"
            defaultValue={deal?.deal_date ?? todayLocalDate()}
            className="field-input"
          />
        </div>

        <div>
          <label className="field-label">
            {isRent ? "Mėnesio nuomos kaina (€)" : "Faktinė pardavimo kaina (€)"}
          </label>
          <input
            type="number"
            name="final_price"
            step="0.01"
            min="0"
            value={finalPrice}
            onChange={(e) => setFinalPrice(e.target.value)}
            className="field-input"
          />
        </div>

        <div>
          <div className="flex items-center justify-between gap-2">
            <label className="field-label">Komisinis atlygis</label>
            <div className="mb-1 flex rounded-lg bg-navy-900/[0.06] p-0.5 text-xs font-semibold" role="group" aria-label="Komisinio įvedimo būdas">
              {(["eur", "percent"] as const).map((mode) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setCommissionMode(mode)}
                  aria-pressed={commissionMode === mode}
                  className={`rounded-md px-2.5 py-0.5 ${
                    commissionMode === mode ? "bg-white text-navy-950 shadow-sm" : "text-navy-950/50 hover:text-navy-950"
                  }`}
                >
                  {mode === "eur" ? "€" : "%"}
                </button>
              ))}
            </div>
          </div>

          {commissionMode === "eur" ? (
            <input
              type="number"
              name="commission_amount"
              step="0.01"
              min="0"
              defaultValue={percentAmount ?? deal?.commission_amount ?? ""}
              className="field-input"
            />
          ) : (
            <>
              <input
                type="number"
                step="0.01"
                min="0"
                value={commissionPercent}
                onChange={(e) => setCommissionPercent(e.target.value)}
                placeholder="pvz. 3"
                aria-label="Komisinis atlygis procentais"
                className="field-input"
              />
              <input type="hidden" name="commission_amount" value={percentAmount ?? ""} />
              <p className="mt-1 text-xs text-navy-950/55">
                {percentAmount != null
                  ? `= ${percentAmount.toLocaleString("lt-LT", { minimumFractionDigits: 2, maximumFractionDigits: 2 })} € (${commissionPercent} % nuo ${isRent ? "nuomos kainos" : "pardavimo kainos"})`
                  : `Įvesk ${isRent ? "nuomos" : "pardavimo"} kainą ir procentą — suma apsiskaičiuos.`}
              </p>
            </>
          )}
        </div>

        <div>
          <label className="field-label">Investicijos į objektą (€)</label>
          <input type="number" name="investment_amount" step="0.01" min="0" defaultValue={deal?.investment_amount ?? ""} className="field-input" />
        </div>

        <div>
          <label className="field-label">Administracinis mokestis (€)</label>
          <input type="number" name="admin_fee_amount" step="0.01" min="0" defaultValue={deal?.admin_fee_amount ?? ""} className="field-input" />
        </div>

        <div>
          <label className="field-label">Kitos išlaidos (€)</label>
          <input type="number" name="expenses_amount" step="0.01" min="0" defaultValue={deal?.expenses_amount ?? ""} className="field-input" />
        </div>

        <div>
          <label className="field-label">Pastabos (nebūtina)</label>
          <textarea name="notes" rows={2} defaultValue={deal?.notes ?? ""} className="field-input" />
        </div>

        <div className="flex justify-end border-t border-navy-900/10 pt-4">
          <button
            type="submit"
            disabled={isSubmitting}
            className="btn-primary disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? "Saugoma..." : isEdit ? "Išsaugoti" : "Sukurti"}
          </button>
        </div>
      </form>
    </div>
  );
}
