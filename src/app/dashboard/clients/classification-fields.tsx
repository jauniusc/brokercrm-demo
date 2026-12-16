"use client";

import { useState } from "react";
import { LITHUANIAN_MUNICIPALITIES } from "../municipalities/municipality-constants";
import { LITHUANIAN_CITIES } from "./client-constants";

// A plain fixed checkbox grid — no free-text "other" input, only the
// listed options.
export function PlainCheckboxGroup({
  name,
  options,
  defaultValues = [],
}: {
  name: string;
  options: string[];
  defaultValues?: string[];
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
      {options.map((option) => (
        <label
          key={option}
          className="flex items-center gap-2 text-sm text-navy-950/80"
        >
          <input
            type="checkbox"
            name={name}
            value={option}
            defaultChecked={defaultValues.includes(option)}
            className="h-4 w-4 rounded border-navy-900/20 text-navy-900 focus:ring-navy-500/30"
          />
          {option}
        </label>
      ))}
    </div>
  );
}

/**
 * Where the contact is looking: city, district, village and street. The
 * first two suggest as you type — typing "K" offers Kaunas, Kauno r.,
 * Klaipėda and so on — but anything can still be typed by hand.
 */
export function LocationFields({
  prefix,
  defaultValue,
}: {
  prefix: string;
  defaultValue?: { city?: string; district?: string; village?: string; street?: string };
}) {
  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <div>
        <label className="field-label">Miestas</label>
        <input
          type="text"
          name={`${prefix}_city`}
          list={`${prefix}_city_options`}
          defaultValue={defaultValue?.city ?? ""}
          placeholder="Pvz. Kaunas"
          className="field-input"
        />
        <datalist id={`${prefix}_city_options`}>
          {LITHUANIAN_CITIES.map((city) => (
            <option key={city} value={city} />
          ))}
        </datalist>
      </div>
      <div>
        <label className="field-label">Rajonas / savivaldybė</label>
        <input
          type="text"
          name={`${prefix}_district`}
          list={`${prefix}_district_options`}
          defaultValue={defaultValue?.district ?? ""}
          placeholder="Pvz. Kauno r."
          className="field-input"
        />
        <datalist id={`${prefix}_district_options`}>
          {LITHUANIAN_MUNICIPALITIES.map((m) => (
            <option key={m} value={m} />
          ))}
        </datalist>
      </div>
      <div>
        <label className="field-label">Kaimas / seniūnija</label>
        <input
          type="text"
          name={`${prefix}_village`}
          defaultValue={defaultValue?.village ?? ""}
          className="field-input"
        />
      </div>
      <div>
        <label className="field-label">Gatvė</label>
        <input
          type="text"
          name={`${prefix}_street`}
          defaultValue={defaultValue?.street ?? ""}
          className="field-input"
        />
      </div>
    </div>
  );
}

export function RangeFields({
  prefix,
  label,
  defaultMin,
  defaultMax,
}: {
  prefix: string;
  label: string;
  defaultMin?: number | null;
  defaultMax?: number | null;
}) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
      <div>
        <label className="field-label">{label} nuo</label>
        <input
          type="number"
          step="any"
          min="0"
          name={`${prefix}_min`}
          defaultValue={defaultMin ?? undefined}
          className="field-input"
        />
      </div>
      <div>
        <label className="field-label">{label} iki</label>
        <input
          type="number"
          step="any"
          min="0"
          name={`${prefix}_max`}
          defaultValue={defaultMax ?? undefined}
          className="field-input"
        />
      </div>
    </div>
  );
}

// A checkbox group where one option (e.g. "Nesvarbu" / "Visos") acts as a
// select-all toggle: checking it selects everything else, and having every
// other option checked is treated the same as that option being checked.
export function SelectAllCheckboxGroup({
  name,
  options,
  allOption,
  defaultValues = [],
  onChange,
}: {
  name: string;
  options: string[];
  allOption: string;
  defaultValues?: string[];
  onChange?: (values: string[]) => void;
}) {
  const others = options.filter((o) => o !== allOption);
  const [selected, setSelected] = useState<string[]>(
    defaultValues.length > 0 ? defaultValues : [],
  );

  const allChecked = others.every((o) => selected.includes(o));

  function toggle(option: string) {
    const next =
      option === allOption
        ? allChecked
          ? []
          : [...others]
        : selected.includes(option)
          ? selected.filter((o) => o !== option)
          : [...selected, option];

    setSelected(next);
    onChange?.(next);
  }

  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-2">
      {options.map((option) => {
        const checked =
          option === allOption ? allChecked : selected.includes(option);

        return (
          <label
            key={option}
            className="flex items-center gap-2 text-sm text-navy-950/80"
          >
            <input
              type="checkbox"
              name={name}
              value={option}
              checked={checked}
              onChange={() => toggle(option)}
              className="h-4 w-4 rounded border-navy-900/20 text-navy-900 focus:ring-navy-500/30"
            />
            {option}
          </label>
        );
      })}
    </div>
  );
}
