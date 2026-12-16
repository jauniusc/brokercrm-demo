"use client";

import { useEffect, useRef, useState } from "react";
import type { OrgMember } from "./get-org-members";
import { Avatar } from "./avatar";
import { memberLabel } from "./member-label";

export function OrgMembersPicker({
  name,
  members,
  defaultSelected = [],
}: {
  name: string;
  members: OrgMember[];
  defaultSelected?: string[];
}) {
  const [open, setOpen] = useState(false);
  const [selected, setSelected] = useState<string[]>(defaultSelected);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;

    function handleClick(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    }

    document.addEventListener("mousedown", handleClick);
    return () => document.removeEventListener("mousedown", handleClick);
  }, [open]);

  if (members.length === 0) {
    return (
      <p className="text-sm text-navy-950/40">
        Organizacijoje kitų narių dar nėra.
      </p>
    );
  }

  function toggle(id: string) {
    setSelected((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id],
    );
  }

  const firstSelected = selected.length === 1 ? members.find((m) => m.id === selected[0]) : null;
  const summary =
    selected.length === 0
      ? "Niekas nepasirinkta"
      : firstSelected
        ? memberLabel(firstSelected.full_name, firstSelected.email)
        : `${selected.length} pasirinkti`;

  return (
    <div ref={containerRef} className="relative w-full sm:max-w-sm">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="field-input flex w-full items-center justify-between gap-2 text-left"
      >
        <span className="truncate">{summary}</span>
        <svg
          viewBox="0 0 24 24"
          fill="none"
          strokeWidth={1.8}
          stroke="currentColor"
          className={`h-4 w-4 shrink-0 text-navy-950/40 transition-transform ${open ? "rotate-180" : ""}`}
        >
          <path strokeLinecap="round" strokeLinejoin="round" d="m6 9 6 6 6-6" />
        </svg>
      </button>

      {/* Rendered unconditionally (unlike the dropdown below) so the values
          survive the dropdown closing — closing it unmounts the checkboxes
          below, which would otherwise silently drop the selection from the
          submitted form. */}
      {selected.map((id) => (
        <input key={id} type="hidden" name={name} value={id} />
      ))}

      {open && (
        <div className="absolute z-20 mt-1 max-h-64 w-full overflow-auto rounded-lg border border-navy-900/10 bg-white p-1 shadow-lg">
          {members.map((member) => {
            const checked = selected.includes(member.id);
            return (
              <label
                key={member.id}
                className="flex cursor-pointer items-center justify-between gap-2 rounded-md px-2 py-1.5 text-sm text-navy-950/80 hover:bg-navy-50"
              >
                <span className="flex min-w-0 items-center gap-2 truncate">
                  <Avatar
                    id={member.id}
                    email={member.email}
                    fullName={member.full_name}
                    avatarUrl={member.avatar_url}
                    size={20}
                  />
                  <span className="truncate">{memberLabel(member.full_name, member.email)}</span>
                </span>
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() => toggle(member.id)}
                  className="sr-only"
                />
                {checked && (
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    strokeWidth={2.2}
                    stroke="currentColor"
                    className="h-4 w-4 shrink-0 text-navy-900"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="m5 13 4 4L19 7" />
                  </svg>
                )}
              </label>
            );
          })}
        </div>
      )}
    </div>
  );
}
