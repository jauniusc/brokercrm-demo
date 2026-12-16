"use client";

import { useState } from "react";
import { ToastForm } from "../toast-form";
import { updateProfileDetails } from "./actions";
import { LISTING_PROPERTY_TYPES } from "../listings/listing-constants";

type Testimonial = { author: string; text: string };

export function ProfileDetailsForm({
  bio,
  phone,
  specializations,
  languages,
  testimonials,
}: {
  bio: string | null;
  phone: string | null;
  specializations: string[] | null;
  languages: string[] | null;
  testimonials: Testimonial[] | null;
}) {
  const [rows, setRows] = useState<Testimonial[]>(
    testimonials && testimonials.length > 0 ? testimonials : [{ author: "", text: "" }],
  );

  function updateRow(index: number, field: keyof Testimonial, value: string) {
    setRows((prev) => prev.map((r, i) => (i === index ? { ...r, [field]: value } : r)));
  }

  function addRow() {
    setRows((prev) => [...prev, { author: "", text: "" }]);
  }

  function removeRow(index: number) {
    setRows((prev) => (prev.length > 1 ? prev.filter((_, i) => i !== index) : prev));
  }

  return (
    <ToastForm
      action={updateProfileDetails}
      successMessage="Profilio informacija išsaugota"
      className="space-y-4"
    >
      <div>
        <label className="field-label">Apie mane</label>
        <textarea
          name="bio"
          defaultValue={bio ?? ""}
          rows={3}
          placeholder="Trumpas aprašymas, kurį matys kolegos ir klientai."
          className="field-input"
        />
      </div>

      <div>
        <label className="field-label">Telefonas</label>
        <input
          type="tel"
          name="phone"
          defaultValue={phone ?? ""}
          placeholder="+370 6xx xxxxx"
          className="field-input"
        />
      </div>

      <div>
        <label className="field-label">Specializacija</label>
        <div className="flex flex-wrap gap-x-4 gap-y-1.5">
          {LISTING_PROPERTY_TYPES.map((t) => (
            <label key={t.value} className="flex items-center gap-1.5 text-sm text-navy-950/80">
              <input
                type="checkbox"
                name="specializations"
                value={t.value}
                defaultChecked={specializations?.includes(t.value) ?? false}
                className="h-3.5 w-3.5"
              />
              {t.label}
            </label>
          ))}
        </div>
      </div>

      <div>
        <label className="field-label">Kalbos (atskirtos kableliu)</label>
        <input
          type="text"
          name="languages"
          defaultValue={(languages ?? []).join(", ")}
          placeholder="Lietuvių, Anglų, Rusų"
          className="field-input"
        />
      </div>

      <div>
        <label className="field-label">Klientų atsiliepimai</label>
        <div className="space-y-1.5">
          {rows.map((row, i) => (
            <div key={i} className="flex gap-1.5">
              <input
                type="text"
                name="testimonial_author"
                value={row.author}
                onChange={(e) => updateRow(i, "author", e.target.value)}
                placeholder="Kliento vardas"
                className="field-input w-1/3 text-xs"
              />
              <input
                type="text"
                name="testimonial_text"
                value={row.text}
                onChange={(e) => updateRow(i, "text", e.target.value)}
                placeholder="Atsiliepimo tekstas"
                className="field-input flex-1 text-xs"
              />
              <button
                aria-label="Pašalinti atsiliepimą"
                type="button"
                onClick={() => removeRow(i)}
                title="Pašalinti"
                className="shrink-0 rounded-md px-2 text-sm text-navy-950/40 hover:bg-navy-50 hover:text-navy-950"
              >
                ✕
              </button>
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={addRow}
          className="mt-1.5 text-xs font-medium text-navy-950/60 hover:text-navy-950 hover:underline"
        >
          + Pridėti atsiliepimą
        </button>
      </div>

      <button type="submit" className="btn-secondary">
        Išsaugoti
      </button>
    </ToastForm>
  );
}
