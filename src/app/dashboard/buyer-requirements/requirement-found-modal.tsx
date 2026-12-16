"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Select } from "@/app/dashboard/select";
import { closeRequirementAsFound } from "./actions";
import { showToast } from "../toast";
import type { MatchListing } from "./matching";
import { useEscapeKey } from "../use-escape-key";

/**
 * Closing a requirement off: which object answered it and what commission
 * it brought. Both are optional — sometimes the object came from outside
 * the system and the number is agreed later.
 */
export function RequirementFoundModal({
  requirementId,
  title,
  matches,
  onClose,
}: {
  requirementId: string;
  title: string;
  matches: MatchListing[];
  onClose: () => void;
}) {
  const router = useRouter();
  useEscapeKey(onClose);
  const [saving, setSaving] = useState(false);

  async function handleSubmit(formData: FormData) {
    if (saving) return;
    setSaving(true);
    try {
      const result = await closeRequirementAsFound(formData);
      if (result?.error) {
        showToast(result.error, "error");
        return;
      }
      showToast("Poreikis pažymėtas kaip rastas");
      onClose();
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="absolute inset-0" onClick={onClose} />

      <form action={handleSubmit} className="card relative z-10 w-full max-w-md space-y-4 p-5">
        <div>
          <p className="text-sm font-semibold text-navy-950">Rasta</p>
          <p className="mt-0.5 truncate text-xs text-navy-950/55">{title}</p>
        </div>

        <input type="hidden" name="id" value={requirementId} />

        <div>
          <label className="field-label">Koks objektas tiko (nebūtina)</label>
          <Select name="matched_listing_id" defaultValue="" className="field-input">
            <option value="">—</option>
            {matches.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <label className="field-label">Gautas komisinis (€)</label>
          <input
            type="number"
            name="commission_amount"
            min="0"
            step="0.01"
            placeholder="0"
            className="field-input"
          />
        </div>

        <div className="flex justify-end gap-2">
          <button type="button" onClick={onClose} className="btn-secondary">
            Atšaukti
          </button>
          <button type="submit" disabled={saving} className="btn-primary disabled:opacity-60">
            {saving ? "Saugoma..." : "Pažymėti kaip rasta"}
          </button>
        </div>
      </form>
    </div>
  );
}
