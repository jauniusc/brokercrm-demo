"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { showToast } from "../toast";
import { updateContactComment } from "./contact-actions";

/**
 * The contact's comment, rewritten on the spot. It is the one field that
 * changes after every call, so it is editable wherever the contact is
 * shown instead of only behind the full edit form. On the contact's page
 * it is simply an open text field with a save button; whoever may not edit
 * the contact sees the text only.
 */
export function QuickComment({
  clientId,
  comment,
  canEdit,
  variant = "card",
  onSaved,
  earlier = [],
}: {
  clientId: string;
  comment: string | null;
  canEdit: boolean;
  /** "card" sits on the contact's page; "popover" is opened from the list. */
  variant?: "card" | "popover";
  onSaved?: () => void;
  /**
   * Notes from the old separate comment thread that aren't in the comment
   * yet (migration 20261018000000 copies them in). Shown read-only, so
   * nothing written there is lost while the database catches up.
   */
  earlier?: { id: string; text: string }[];
}) {
  const router = useRouter();
  const [value, setValue] = useState(comment ?? "");
  const [saved, setSaved] = useState(comment ?? "");
  const [saving, setSaving] = useState(false);
  const dirty = value.trim() !== saved.trim();

  // Leaving the page with an unsaved comment asks first.
  useEffect(() => {
    if (variant !== "card" || !dirty) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [variant, dirty]);

  async function save() {
    if (saving) return;
    setSaving(true);
    try {
      const result = await updateContactComment(clientId, value);
      if (result?.error) {
        showToast(result.error, "error");
        return;
      }
      setSaved(value.trim());
      showToast("Komentaras išsaugotas");
      onSaved?.();
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  function cancel() {
    setValue(saved);
    onSaved?.();
  }

  const editor = (
    <div className="space-y-2">
      <textarea
        value={value}
        autoFocus
        rows={variant === "popover" ? 5 : 4}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          // Ctrl/⌘+Enter saves; Esc puts it back the way it was.
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            void save();
          }
          if (e.key === "Escape") {
            e.preventDefault();
            cancel();
          }
        }}
        placeholder="Ką svarbu atsiminti apie šį kontaktą?"
        className="field-input"
      />
      <div className="flex items-center justify-end gap-2">
        <span className="mr-auto text-[11px] text-navy-950/40">Ctrl+Enter — išsaugoti</span>
        <button type="button" onClick={cancel} className="btn-secondary btn-sm">
          Atšaukti
        </button>
        <button
          type="button"
          onClick={save}
          disabled={saving || value.trim() === saved.trim()}
          className="btn-primary btn-sm disabled:opacity-50"
        >
          {saving ? "Saugoma..." : "Išsaugoti"}
        </button>
      </div>
    </div>
  );

  if (variant === "popover") {
    return (
      <div className="w-[320px] space-y-2">
        <p className="text-xs font-semibold text-navy-950">Komentaras</p>
        {editor}
      </div>
    );
  }

  const earlierList = earlier.length > 0 && (
    <ul className="mt-3 space-y-1.5 border-t border-navy-900/[0.06] pt-3">
      {earlier.map((note) => (
        <li key={note.id} className="text-sm whitespace-pre-wrap text-navy-950/70">
          {note.text}
        </li>
      ))}
    </ul>
  );

  if (!canEdit) {
    return (
      <div className="card p-6">
        <p className="mb-2 text-sm font-semibold text-navy-950">Komentaras</p>
        {saved ? (
          <p className="text-sm whitespace-pre-wrap text-navy-950/70">{saved}</p>
        ) : earlier.length === 0 ? (
          <p className="text-sm text-navy-950/35">Komentaro dar nėra.</p>
        ) : null}
        {earlierList}
      </div>
    );
  }

  return (
    <div className="card p-6">
      <label htmlFor={`comment-${clientId}`} className="mb-2 block text-sm font-semibold text-navy-950">
        Komentaras
      </label>
      <textarea
        id={`comment-${clientId}`}
        value={value}
        rows={Math.min(14, Math.max(4, value.split("\n").length + 1))}
        onChange={(e) => setValue(e.target.value)}
        onKeyDown={(e) => {
          // Ctrl/⌘+Enter saves.
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            void save();
          }
        }}
        placeholder="Ką svarbu atsiminti apie šį kontaktą?"
        className="field-input"
      />
      <div className="mt-2 flex items-center justify-end gap-2">
        <span className="mr-auto text-[11px] text-navy-950/40">
          {dirty ? "Yra neišsaugotų pakeitimų · Ctrl+Enter — išsaugoti" : "Ctrl+Enter — išsaugoti"}
        </span>
        {dirty && (
          <button type="button" onClick={() => setValue(saved)} className="btn-secondary btn-sm">
            Atšaukti
          </button>
        )}
        <button
          type="button"
          onClick={save}
          disabled={saving || !dirty}
          className="btn-primary btn-sm disabled:opacity-50"
        >
          {saving ? "Saugoma..." : "Išsaugoti"}
        </button>
      </div>
      {earlierList}
    </div>
  );
}
