"use client";

import { Select } from "@/app/dashboard/select";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createPartner, updatePartner } from "./actions";
import { showToast } from "../toast";
import { PARTNER_CATEGORIES } from "./partner-constants";
import type { Partner } from "./partners-manager";
import { ContactPhotoField } from "../contact-photo";
import { useDirtyClose } from "../use-dirty-close";
import { useEscapeKey } from "../use-escape-key";

export function PartnerModal({
  partner,
  orgId,
  onClose,
}: {
  partner: Partner | null;
  orgId: string;
  onClose: () => void;
}) {
  const router = useRouter();
  const { onInput, requestClose } = useDirtyClose(onClose);
  useEscapeKey(requestClose);
  const isEdit = partner !== null;

  const submittingRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(formData: FormData) {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      const result = isEdit ? await updatePartner(formData) : await createPartner(formData);

      // Refused (e.g. not the author): keep the modal open with what was typed.
      if (result?.error) {
        showToast(result.error, "error");
        return;
      }

      showToast(isEdit ? "Partneris išsaugotas" : "Partneris pridėtas");
      onClose();
      router.refresh();
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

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
            {isEdit ? "Redaguoti partnerį" : "Naujas partneris"}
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

        {isEdit && <input type="hidden" name="id" value={partner.id} />}

        {/* A photo can only be attached once the record exists, so a brand
            new partner gets the field after the first save. */}
        {isEdit ? (
          <ContactPhotoField
            kind="partner"
            contactId={partner.id}
            orgId={orgId}
            name={partner.name}
            photoUrl={partner.photoUrl ?? null}
          />
        ) : (
          <p className="rounded-lg bg-navy-50 px-3 py-2 text-xs text-navy-950/50">
            Nuotrauką galėsi įkelti iškart po išsaugojimo.
          </p>
        )}

        <div>
          <label className="field-label">Vardas / pavadinimas</label>
          <input
            type="text"
            name="name"
            required
            autoFocus
            defaultValue={partner?.name ?? ""}
            className="field-input"
          />
        </div>

        <div>
          <label className="field-label">Specializacija</label>
          <Select name="category" required defaultValue={partner?.category ?? ""} className="field-input">
            <option value="" disabled>
              — pasirink —
            </option>
            {PARTNER_CATEGORIES.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Select>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="field-label">Telefonas</label>
            <input type="tel" name="phone" defaultValue={partner?.phone ?? ""} className="field-input" />
          </div>
          <div>
            <label className="field-label">El. paštas</label>
            <input type="email" name="email" defaultValue={partner?.email ?? ""} className="field-input" />
          </div>
        </div>

        <div>
          <label className="field-label">Įmonė (nebūtina)</label>
          <input type="text" name="company" defaultValue={partner?.company ?? ""} className="field-input" />
        </div>

        <div>
          <label className="field-label">Pastabos</label>
          <textarea name="notes" rows={3} defaultValue={partner?.notes ?? ""} className="field-input" />
        </div>

        <div className="flex justify-end border-t border-navy-900/10 pt-4">
          <button
            type="submit"
            disabled={isSubmitting}
            className="btn-primary disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isSubmitting ? "Saugoma..." : isEdit ? "Išsaugoti" : "Pridėti"}
          </button>
        </div>
      </form>
    </div>
  );
}
