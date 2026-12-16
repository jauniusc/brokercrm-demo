"use client";

import { Select } from "@/app/dashboard/select";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createBuyerRequirement, updateBuyerRequirement } from "./actions";
import { showToast } from "../toast";
import { BUILDING_TYPES, FINISHING_STATUSES, HEATING_TYPES } from "../listings/listing-constants";
import { LITHUANIAN_MUNICIPALITIES } from "../municipalities/municipality-constants";
import { LITHUANIAN_CITIES } from "../clients/client-constants";
import type { LinkOption } from "../tasks/task-constants";
import type { BuyerRequirement } from "./buyer-requirements-manager";
import {
  COUNTRIES,
  DEAL_TYPES,
  PROPERTY_CATEGORIES,
  PROPERTY_CATEGORY_BY_VALUE,
  URGENCY_LEVELS,
} from "./requirement-constants";
import { useDirtyClose } from "../use-dirty-close";
import { useEscapeKey } from "../use-escape-key";

export function BuyerRequirementModal({
  requirement,
  clients,
  onClose,
}: {
  requirement: BuyerRequirement | null;
  clients: LinkOption[];
  onClose: () => void;
}) {
  const router = useRouter();
  const { onInput, requestClose } = useDirtyClose(onClose);
  useEscapeKey(requestClose);
  const isEdit = requirement !== null;
  const [dealType, setDealType] = useState(requirement?.deal_type ?? "pirkimas");
  const [main, setMain] = useState(requirement?.property_main ?? "");
  const [subtypes, setSubtypes] = useState<string[]>(requirement?.property_subtypes ?? []);
  const [urgency, setUrgency] = useState(requirement?.urgency ?? "normal");

  const submittingRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const category = main ? PROPERTY_CATEGORY_BY_VALUE[main] : null;

  function pickMain(value: string) {
    setMain((prev) => {
      if (prev === value) {
        setSubtypes([]);
        return "";
      }
      // Sub-choices belong to one category, so switching clears them.
      setSubtypes([]);
      return value;
    });
  }

  async function handleSubmit(formData: FormData) {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      const result = isEdit
        ? await updateBuyerRequirement(formData)
        : await createBuyerRequirement(formData);
      if (result?.error) {
        showToast(result.error, "error");
        return;
      }
      showToast(isEdit ? "Poreikis išsaugotas" : "Poreikis sukurtas");
      onClose();
      router.refresh();
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:items-center">
      <div className="absolute inset-0" onClick={requestClose} />

      <form
        action={handleSubmit}
        onInput={onInput}
        className="card relative z-10 flex max-h-[88vh] w-full max-w-lg flex-col p-0"
      >
        <div className="flex shrink-0 items-center justify-between border-b border-navy-900/[0.07] px-5 py-3">
          <p className="text-sm font-semibold text-navy-950">
            {isEdit ? "Redaguoti poreikį" : "Naujas poreikis"}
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

        <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {isEdit && <input type="hidden" name="id" value={requirement.id} />}

          {/* Buying or renting, in letters you can read across the room. */}
          <div className="flex gap-2">
            <input type="hidden" name="deal_type" value={dealType} />
            {DEAL_TYPES.map((type) => (
              <button
                key={type.value}
                type="button"
                onClick={() => setDealType(type.value)}
                className={`flex-1 rounded-xl px-4 py-3 text-base font-extrabold tracking-wide transition ${
                  dealType === type.value
                    ? "bg-navy-900 text-white shadow-sm"
                    : "bg-navy-50 text-navy-950/45 hover:bg-navy-100"
                }`}
              >
                {type.label}
              </button>
            ))}
          </div>

          {/* The category replaces the old free-text "Pirkėjo poreikis". */}
          <div>
            <label className="field-label">Ko ieško</label>
            <input type="hidden" name="property_main" value={main} />
            <div className="grid grid-cols-1 gap-1.5 sm:grid-cols-2">
              {PROPERTY_CATEGORIES.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => pickMain(c.value)}
                  className={`flex items-center gap-2 rounded-xl border px-3 py-2 text-left text-sm transition ${
                    main === c.value
                      ? "border-navy-900 bg-navy-900 text-white"
                      : "border-navy-900/10 bg-white text-navy-950/80 hover:border-navy-900/30"
                  }`}
                >
                  <span className="text-base">{c.icon}</span>
                  <span className="min-w-0 truncate font-medium">{c.label}</span>
                </button>
              ))}
            </div>
          </div>

          {category && (
            <div>
              <label className="field-label">{category.icon} {category.label} — tikslinis tipas</label>
              <div className="flex flex-wrap gap-1.5">
                {category.subtypes.map((sub) => {
                  const active = subtypes.includes(sub);
                  return (
                    <button
                      key={sub}
                      type="button"
                      onClick={() =>
                        setSubtypes((prev) =>
                          active ? prev.filter((s) => s !== sub) : [...prev, sub],
                        )
                      }
                      className={`rounded-lg px-2.5 py-1.5 text-xs font-medium transition ${
                        active ? "bg-navy-900 text-white" : "bg-navy-50 text-navy-950/60 hover:bg-navy-100"
                      }`}
                    >
                      {sub}
                    </button>
                  );
                })}
              </div>
              {subtypes.map((sub) => (
                <input key={sub} type="hidden" name="property_subtypes" value={sub} />
              ))}
            </div>
          )}

          <div>
            <label className="field-label">Pavadinimas</label>
            <input
              type="text"
              name="title"
              required
              placeholder="Pvz. Butas šeimai Žvėryne iki 250k"
              defaultValue={requirement?.title ?? ""}
              className="field-input"
            />
          </div>

          <div>
            <label className="field-label">Susijęs kontaktas (nebūtina)</label>
            <Select name="client_id" defaultValue={requirement?.client_id ?? ""} className="field-input">
              <option value="">—</option>
              {clients.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.label}
                </option>
              ))}
            </Select>
          </div>

          {/* Where: country, city, district, street. */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="field-label">Šalis</label>
              <input
                type="text"
                name="country"
                list="requirement-countries"
                defaultValue={requirement?.country ?? "Lietuva"}
                className="field-input"
              />
              <datalist id="requirement-countries">
                {COUNTRIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="field-label">Miestas</label>
              <input
                type="text"
                name="city"
                list="requirement-cities"
                defaultValue={requirement?.city ?? ""}
                className="field-input"
              />
              <datalist id="requirement-cities">
                {LITHUANIAN_CITIES.map((c) => (
                  <option key={c} value={c} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="field-label">Rajonas / savivaldybė</label>
              <input
                type="text"
                name="district"
                list="requirement-districts"
                defaultValue={requirement?.district ?? ""}
                className="field-input"
              />
              <datalist id="requirement-districts">
                {LITHUANIAN_MUNICIPALITIES.map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </div>
            <div>
              <label className="field-label">Gatvė</label>
              <input
                type="text"
                name="street"
                defaultValue={requirement?.street ?? ""}
                className="field-input"
              />
            </div>
          </div>

          <div>
            <label className="field-label">Kiti tinkami rajonai (nebūtina)</label>
            <input
              type="text"
              name="locations"
              placeholder="Fabijoniškės, Justiniškės"
              defaultValue={requirement?.locations ?? ""}
              className="field-input"
            />
          </div>

          {/* Nothing here can be negative. */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="field-label">Plotas nuo (m²)</label>
              <input
                type="number"
                name="area_min"
                min="0"
                step="0.01"
                defaultValue={requirement?.area_min ?? ""}
                className="field-input"
              />
            </div>
            <div>
              <label className="field-label">Plotas iki (m²)</label>
              <input
                type="number"
                name="area_max"
                min="0"
                step="0.01"
                defaultValue={requirement?.area_max ?? ""}
                className="field-input"
              />
            </div>
            <div>
              <label className="field-label">Kaina nuo (€)</label>
              <input
                type="number"
                name="price_min"
                min="0"
                step="1"
                defaultValue={requirement?.price_min ?? ""}
                className="field-input"
              />
            </div>
            <div>
              <label className="field-label">Kaina iki (€)</label>
              <input
                type="number"
                name="price_max"
                min="0"
                step="1"
                defaultValue={requirement?.price_max ?? ""}
                className="field-input"
              />
            </div>
          </div>

          <div>
            <label className="field-label">Skubumas</label>
            <input type="hidden" name="urgency" value={urgency} />
            <div className="flex flex-wrap gap-1.5">
              {URGENCY_LEVELS.map((level) => (
                <button
                  key={level.value}
                  type="button"
                  onClick={() => setUrgency(level.value)}
                  style={
                    urgency === level.value
                      ? { backgroundColor: level.color, color: "#fff" }
                      : { backgroundColor: level.bg, color: level.color }
                  }
                  className="rounded-lg px-2.5 py-1.5 text-xs font-semibold transition"
                >
                  {level.label}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="field-label">Laikotarpis nuo</label>
              <input
                type="date"
                name="period_from"
                defaultValue={requirement?.period_from ?? ""}
                className="field-input"
              />
            </div>
            <div>
              <label className="field-label">Laikotarpis iki</label>
              <input
                type="date"
                name="period_to"
                defaultValue={requirement?.period_to ?? ""}
                className="field-input"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="field-label">Kambarių sk.</label>
              <input
                type="text"
                name="rooms"
                placeholder="2-4"
                defaultValue={requirement?.rooms ?? ""}
                className="field-input"
              />
            </div>
            <div>
              <label className="field-label">Šildymas</label>
              <Select name="heating" defaultValue={requirement?.heating ?? ""} className="field-input">
                <option value="">—</option>
                {HEATING_TYPES.map((h) => (
                  <option key={h} value={h}>
                    {h}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="field-label">Įrengimas</label>
              <Select name="finishing" defaultValue={requirement?.finishing ?? ""} className="field-input">
                <option value="">—</option>
                {FINISHING_STATUSES.map((f) => (
                  <option key={f} value={f}>
                    {f}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="field-label">Pastato tipas</label>
              <Select
                name="building_type"
                defaultValue={requirement?.building_type ?? ""}
                className="field-input"
              >
                <option value="">—</option>
                {BUILDING_TYPES.map((b) => (
                  <option key={b} value={b}>
                    {b}
                  </option>
                ))}
              </Select>
            </div>
          </div>

          <div>
            <label className="field-label">Komentaras</label>
            <textarea
              name="comment"
              rows={3}
              placeholder="Ką svarbu žinoti apie šį poreikį"
              defaultValue={requirement?.comment ?? ""}
              className="field-input"
            />
          </div>

          <label className="flex items-center gap-2 text-sm text-navy-950/70">
            <input
              type="checkbox"
              name="is_shared"
              defaultChecked={requirement?.is_shared ?? false}
              className="h-4 w-4"
            />
            Matoma visai organizacijai
          </label>
        </div>

        <div className="flex shrink-0 justify-end border-t border-navy-900/[0.07] px-5 py-3">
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
