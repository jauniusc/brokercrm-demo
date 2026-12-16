"use client";

import { useState } from "react";

export function CheckboxGroup({
  name,
  options,
  defaultValues = [],
}: {
  name: string;
  options: string[];
  defaultValues?: string[];
}) {
  const knownValues = new Set(options);
  const [customTags, setCustomTags] = useState(
    defaultValues.filter((v) => !knownValues.has(v)),
  );
  const [customInput, setCustomInput] = useState("");

  function addCustomTag() {
    const value = customInput.trim();
    if (!value || customTags.includes(value) || knownValues.has(value)) {
      setCustomInput("");
      return;
    }
    setCustomTags((prev) => [...prev, value]);
    setCustomInput("");
  }

  return (
    <div data-checkbox-group className="space-y-3">
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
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

      {customTags.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {customTags.map((tag) => (
            <span
              key={tag}
              className="badge flex items-center gap-1.5 bg-navy-100 text-navy-800"
            >
              <input type="hidden" name={name} value={tag} />
              {tag}
              <button
                type="button"
                onClick={() =>
                  setCustomTags((prev) => prev.filter((t) => t !== tag))
                }
                className="text-navy-800/50 hover:text-red-600"
                aria-label={`Pašalinti „${tag}“`}
              >
                ✕
              </button>
            </span>
          ))}
        </div>
      )}

      <div className="flex gap-2">
        <input
          type="text"
          value={customInput}
          onChange={(e) => setCustomInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              addCustomTag();
            }
          }}
          placeholder="Kita (jei nėra sąraše) — įrašyk ir spausk „Pridėti“"
          className="field-input flex-1 py-1.5 text-sm"
        />
        <button
          type="button"
          onClick={addCustomTag}
          className="btn-secondary btn-sm"
        >
          Pridėti
        </button>
      </div>
    </div>
  );
}
