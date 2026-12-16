"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";

// A cell that opens a small editor for just that one value, instead of the
// whole task form. Fixed-positioned so the task table's scroll container
// doesn't clip it. `trigger` must not contain buttons or links of its own.
export function FieldPopover({
  label,
  trigger,
  children,
  width = 300,
  disabled = false,
}: {
  label: string;
  trigger: ReactNode;
  children: (close: () => void) => ReactNode;
  width?: number;
  disabled?: boolean;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const [position, setPosition] = useState<CSSProperties | null>(null);

  useEffect(() => {
    if (!position) return;

    const isInside = (target: EventTarget | null) =>
      target instanceof Node &&
      (panelRef.current?.contains(target) || buttonRef.current?.contains(target));

    function closeOnOutsidePointer(e: PointerEvent) {
      if (!isInside(e.target)) setPosition(null);
    }
    function closeOnEscape(e: KeyboardEvent) {
      if (e.key === "Escape") {
        // Handled here, so a dialog this popover sits in stays open.
        e.preventDefault();
        setPosition(null);
      }
    }
    function closeOnOutsideScroll(e: Event) {
      if (!isInside(e.target)) setPosition(null);
    }

    document.addEventListener("pointerdown", closeOnOutsidePointer);
    document.addEventListener("keydown", closeOnEscape);
    window.addEventListener("scroll", closeOnOutsideScroll, true);
    window.addEventListener("resize", closeOnOutsideScroll);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutsidePointer);
      document.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("scroll", closeOnOutsideScroll, true);
      window.removeEventListener("resize", closeOnOutsideScroll);
    };
  }, [position]);

  if (disabled) return <>{trigger}</>;

  function toggle() {
    if (position || !buttonRef.current) {
      setPosition(null);
      return;
    }
    const rect = buttonRef.current.getBoundingClientRect();
    // Never wider than a phone screen.
    const panelWidth = Math.min(width, window.innerWidth - 16);
    const left = Math.max(8, Math.min(rect.left, window.innerWidth - panelWidth - 8));
    const spaceBelow = window.innerHeight - rect.bottom;
    const openUp = spaceBelow < 380 && rect.top > spaceBelow;
    setPosition(
      openUp
        ? { left, width: panelWidth, bottom: window.innerHeight - rect.top + 4 }
        : { left, width: panelWidth, top: rect.bottom + 4 },
    );
  }

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        onClick={toggle}
        title={`Keisti: ${label}`}
        aria-expanded={position !== null}
        className={`-mx-1.5 -my-1 block w-[calc(100%+0.75rem)] rounded-lg px-1.5 py-1 text-left transition hover:bg-navy-900/[0.04] hover:ring-1 hover:ring-navy-900/10 ${
          position ? "bg-navy-900/[0.04] ring-1 ring-navy-900/20" : ""
        }`}
      >
        {trigger}
      </button>

      {position && (
        <div
          ref={panelRef}
          role="dialog"
          aria-label={label}
          style={position}
          onClick={(e) => e.stopPropagation()}
          className="fixed z-50 max-h-[70vh] overflow-y-auto rounded-xl border border-navy-900/10 bg-white p-3 text-left whitespace-normal shadow-xl"
        >
          <p className="mb-2 text-xs font-semibold text-navy-950/60">{label}</p>
          {children(() => setPosition(null))}
        </div>
      )}
    </>
  );
}
