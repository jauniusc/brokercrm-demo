"use client";

import { useEffect, useState } from "react";

// A minimal global toast: a module-level subscriber list instead of React
// context, so any client component can call showToast(...) without needing
// to be wrapped in a provider — <ToastHost/> (mounted once, in the mobile
// nav shell) is the only thing that needs to know about it.
type ToastAction = { label: string; onAction: () => void };
type ToastMessage = {
  id: number;
  text: string;
  tone: "success" | "error";
  action?: ToastAction;
  durationMs: number;
};
type Listener = (msg: ToastMessage) => void;

let listeners: Listener[] = [];
let idCounter = 0;

export function showToast(
  text: string,
  tone: "success" | "error" = "success",
  // `action` adds a button to the toast (e.g. "Atšaukti" after a delete).
  options: { action?: ToastAction; durationMs?: number } = {},
) {
  const msg: ToastMessage = {
    id: idCounter++,
    text,
    tone,
    action: options.action,
    durationMs: options.durationMs ?? 2500,
  };
  listeners.forEach((l) => l(msg));
}

export function ToastHost() {
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  useEffect(() => {
    function handle(msg: ToastMessage) {
      setToasts((prev) => [...prev, msg]);
      setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== msg.id));
      }, msg.durationMs);
    }

    listeners.push(handle);
    return () => {
      listeners = listeners.filter((l) => l !== handle);
    };
  }, []);

  if (toasts.length === 0) return null;

  return (
    <div className="pointer-events-none fixed inset-x-0 bottom-4 z-[100] flex flex-col items-center gap-2 px-4 sm:bottom-6">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`pointer-events-auto flex max-w-full items-center gap-2 rounded-full px-4 py-2.5 text-sm font-medium text-white shadow-lg ${
            t.tone === "error" ? "bg-red-600" : "bg-navy-950"
          }`}
        >
          {t.tone === "success" ? (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              strokeWidth={2.2}
              stroke="currentColor"
              className="h-4 w-4 shrink-0"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="m5 13 4 4L19 7" />
            </svg>
          ) : (
            <svg
              viewBox="0 0 24 24"
              fill="none"
              strokeWidth={2.2}
              stroke="currentColor"
              className="h-4 w-4 shrink-0"
            >
              <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86 1.82 18a1 1 0 0 0 .86 1.5h18.64a1 1 0 0 0 .86-1.5L13.71 3.86a1 1 0 0 0-1.72 0Z" />
            </svg>
          )}
          <span className="truncate">{t.text}</span>
          {t.action && (
            <button
              type="button"
              onClick={() => {
                t.action?.onAction();
                setToasts((prev) => prev.filter((x) => x.id !== t.id));
              }}
              className="ml-1 shrink-0 rounded-full bg-white/15 px-3 py-0.5 text-xs font-semibold hover:bg-white/25"
            >
              {t.action.label}
            </button>
          )}
        </div>
      ))}
    </div>
  );
}
