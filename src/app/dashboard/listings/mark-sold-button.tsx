"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Select } from "@/app/dashboard/select";
import { markListingSold } from "../buyer-requirements/actions";
import { showToast } from "../toast";
import type { LinkOption } from "../tasks/task-constants";
import { useEscapeKey } from "../use-escape-key";

/**
 * Marking an object as sold: who bought it (optional) and which client
 * requirement that answered. The object goes to the archive and the
 * requirement closes as "rasta" with the same commission.
 */
export function MarkSoldButton({
  listingId,
  listingTitle,
  isRent,
  clients,
  requirements,
}: {
  listingId: string;
  listingTitle: string;
  isRent: boolean;
  clients: LinkOption[];
  requirements: { id: string; title: string }[];
}) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  useEscapeKey(() => setOpen(false), open);
  const [saving, setSaving] = useState(false);

  const label = isRent ? "Išnuomota" : "Parduota";

  async function handleSubmit(formData: FormData) {
    if (saving) return;
    setSaving(true);
    try {
      const result = await markListingSold(formData);
      if (result?.error) {
        showToast(result.error, "error");
        return;
      }
      showToast(`${label} — objektas perkeltas į archyvą`);
      setOpen(false);
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <>
      <button type="button" onClick={() => setOpen(true)} className="btn-secondary">
        {label}
      </button>

      {open && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="absolute inset-0" onClick={() => setOpen(false)} />

          <form action={handleSubmit} className="card relative z-10 w-full max-w-md space-y-4 p-5">
            <div>
              <p className="text-sm font-semibold text-navy-950">{label}</p>
              <p className="mt-0.5 truncate text-xs text-navy-950/55">{listingTitle}</p>
            </div>

            <input type="hidden" name="listing_id" value={listingId} />

            <div>
              <label className="field-label">Kam parduota (nebūtina)</label>
              <Select name="sold_to_client_id" defaultValue="" className="field-input">
                <option value="">—</option>
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.label}
                  </option>
                ))}
              </Select>
            </div>

            <div>
              <label className="field-label">Kokį poreikį patenkino (nebūtina)</label>
              <Select name="sold_requirement_id" defaultValue="" className="field-input">
                <option value="">—</option>
                {requirements.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.title}
                  </option>
                ))}
              </Select>
              <p className="mt-1 text-xs text-navy-950/45">
                Pasirinktas poreikis bus automatiškai uždarytas kaip „Rasta“.
              </p>
            </div>

            <div>
              <label className="field-label">Gautas komisinis (€)</label>
              <input
                type="number"
                name="sold_commission"
                min="0"
                step="0.01"
                placeholder="0"
                className="field-input"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setOpen(false)} className="btn-secondary">
                Atšaukti
              </button>
              <button type="submit" disabled={saving} className="btn-primary disabled:opacity-60">
                {saving ? "Saugoma..." : `Pažymėti ir archyvuoti`}
              </button>
            </div>
          </form>
        </div>
      )}
    </>
  );
}
