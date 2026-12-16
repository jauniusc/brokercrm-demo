"use client";

import { useState } from "react";
import { useEscapeKey } from "./use-escape-key";

// A stronger confirmation than a single window.confirm() for the most
// destructive deletes (whole records, not just "remove one photo"): first
// a plain warning step, then a second step that only unlocks the actual
// delete once the user types the item's own name back — forces them to
// actually read what they're about to permanently remove rather than
// reflexively clicking through a dialog.
export function DeleteWithCodeButton({
  confirmText,
  confirmValue,
  className,
  children,
  formAction,
  disabled,
}: {
  confirmText: string;
  confirmValue: string;
  className?: string;
  children: React.ReactNode;
  // Only needed when this button shares a <form> with other actions (e.g.
  // a delete button living inside an edit form) — passed straight through
  // to the real submit button, same as a plain <button formAction=...>.
  formAction?: (formData: FormData) => void | Promise<void>;
  disabled?: boolean;
}) {
  const [open, setOpen] = useState(false);
  useEscapeKey(() => setOpen(false), open);
  const [typed, setTyped] = useState("");

  const matches = typed.trim().toLowerCase() === confirmValue.trim().toLowerCase();

  if (!open) {
    return (
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className={className}
      >
        {children}
      </button>
    );
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4"
      onClick={() => setOpen(false)}
    >
      <div
        className="card w-full max-w-sm space-y-4 p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <p className="text-sm font-semibold text-navy-950">
          Ar tikrai nori ištrinti?
        </p>
        <p className="text-sm text-navy-950/70">{confirmText}</p>

        <div>
          <label className="field-label">
            Įrašyk „{confirmValue}&quot;, kad patvirtintum
          </label>
          <input
            type="text"
            value={typed}
            onChange={(e) => setTyped(e.target.value)}
            autoFocus
            className="field-input"
          />
        </div>

        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="btn-secondary btn-sm"
          >
            Atšaukti
          </button>
          <button
            type="submit"
            formAction={formAction}
            disabled={!matches || disabled}
            className="btn-danger btn-sm disabled:cursor-not-allowed disabled:opacity-50"
          >
            Ištrinti negrįžtamai
          </button>
        </div>
      </div>
    </div>
  );
}
