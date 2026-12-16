"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { ToastHost } from "./toast";

// The sidebar is rendered server-side (it needs org/profile data) and
// handed in as a prop; this shell only owns whether it's shown on small
// screens, where it becomes an off-canvas drawer instead of a static column.
export function MobileNavShell({
  sidebar,
  children,
}: {
  sidebar: React.ReactNode;
  children: React.ReactNode;
}) {
  const [open, setOpen] = useState(false);

  const pathname = usePathname();
  const [lastPathname, setLastPathname] = useState(pathname);
  if (pathname !== lastPathname) {
    setLastPathname(pathname);
    setOpen(false);
  }

  // Escape closes the drawer, same as tapping the dimmed backdrop.
  useEffect(() => {
    if (!open) return;
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false);
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open]);

  return (
    <div className="flex h-screen overflow-hidden bg-navy-50 supports-[height:100dvh]:h-dvh">
      <div className="fixed inset-x-0 top-0 z-30 flex items-center justify-between bg-navy-950 px-4 py-3 pt-[max(0.75rem,env(safe-area-inset-top))] text-white lg:hidden">
        <Link href="/dashboard" className="text-sm font-bold">
          Broker CRM
        </Link>
        <button
          type="button"
          onClick={() => setOpen(true)}
          aria-label="Atidaryti meniu"
          aria-expanded={open}
          className="rounded-lg p-2 hover:bg-white/10"
        >
          <svg
            viewBox="0 0 24 24"
            fill="none"
            strokeWidth={1.8}
            stroke="currentColor"
            className="h-6 w-6"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M3.75 6.75h16.5M3.75 12h16.5M3.75 17.25h16.5"
            />
          </svg>
        </button>
      </div>

      {open && (
        <div
          className="fixed inset-0 z-40 bg-black/40 lg:hidden"
          aria-hidden="true"
          onClick={() => setOpen(false)}
        />
      )}

      <div
        className={`fixed inset-y-0 left-0 z-50 w-64 shrink-0 transform transition-transform duration-200 ease-out lg:static lg:z-auto lg:h-full lg:translate-x-0 lg:self-stretch ${
          open ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {sidebar}
      </div>

      {/* The assistant button floats over the bottom-right corner, so on a
          phone the page keeps room underneath for the last card to be read
          and tapped. */}
      <main className="flex-1 overflow-y-auto p-4 pt-20 pb-20 sm:p-6 sm:pt-20 sm:pb-20 lg:p-8 lg:pt-8 lg:pb-10">
        {children}
      </main>

      <ToastHost />
    </div>
  );
}
