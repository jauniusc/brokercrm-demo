"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

export type TaskMenuItem = { icon: string; label: string; onSelect: () => void };

// Fixed-positioned so it isn't clipped by the task table's scroll container
// (overflow-x on the table also clips vertically, hiding menus on the last rows).
// Clicks stay inside the menu, so it also works on a card that opens on click.
export function TaskRowMenu({
  items,
  trigger,
  triggerClassName,
  label = "Daugiau veiksmų",
}: {
  items: TaskMenuItem[];
  // Replaces the default "⋯" button content (e.g. a small "Atidėti" chip).
  trigger?: ReactNode;
  triggerClassName?: string;
  label?: string;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<CSSProperties | null>(null);

  useEffect(() => {
    if (!position) return;

    function closeOnOutsidePointer(e: PointerEvent) {
      const target = e.target as Node;
      if (menuRef.current?.contains(target) || buttonRef.current?.contains(target)) return;
      setPosition(null);
    }
    function close() {
      setPosition(null);
    }
    function closeOnEscape(e: KeyboardEvent) {
      if (e.key === "Escape") setPosition(null);
    }

    document.addEventListener("pointerdown", closeOnOutsidePointer);
    document.addEventListener("keydown", closeOnEscape);
    window.addEventListener("scroll", close, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
      document.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("scroll", close, true);
      window.removeEventListener("resize", close);
    };
  }, [position]);

  if (items.length === 0) return null;

  function toggle() {
    if (position || !buttonRef.current) {
      setPosition(null);
      return;
    }
    const rect = buttonRef.current.getBoundingClientRect();
    const right = window.innerWidth - rect.right;
    const estimatedHeight = items.length * 40 + 12;
    setPosition(
      rect.bottom + estimatedHeight > window.innerHeight
        ? { right, bottom: window.innerHeight - rect.top + 4 }
        : { right, top: rect.bottom + 4 },
    );
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          toggle();
        }}
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={position !== null}
        className={
          triggerClassName ??
          `rounded-lg px-2 py-0.5 text-xl leading-none text-navy-950/50 hover:bg-navy-50 hover:text-navy-950 ${
            position ? "bg-navy-50 text-navy-950" : ""
          }`
        }
      >
        {trigger ?? "⋯"}
      </button>

      {position && (
        <div
          ref={menuRef}
          role="menu"
          style={position}
          className="fixed z-50 min-w-48 rounded-xl border border-navy-900/10 bg-white p-1 shadow-lg"
        >
          {items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              onClick={(e) => {
                e.stopPropagation();
                setPosition(null);
                item.onSelect();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-left text-sm text-navy-950 hover:bg-navy-50"
            >
              <span className="w-5 text-center">{item.icon}</span>
              {item.label}
            </button>
          ))}
        </div>
      )}
    </>
  );
}
