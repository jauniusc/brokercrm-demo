"use client";

import { useEffect, useRef } from "react";

// Escape closes the topmost open dialog only: a confirmation opened on top
// of a form closes alone, and the form stays. Every dialog registers on a
// shared stack while it's open; one window listener serves them all.
const stack: { current: () => void }[] = [];

function onKeyDown(event: KeyboardEvent) {
  if (event.key !== "Escape" || stack.length === 0) return;
  // A custom select or autocomplete inside the dialog closes its own list
  // first and marks the event handled.
  if (event.defaultPrevented) return;
  event.preventDefault();
  stack[stack.length - 1].current();
}

export function useEscapeKey(onEscape: () => void, active = true) {
  const handler = useRef(onEscape);

  useEffect(() => {
    handler.current = onEscape;
  });

  useEffect(() => {
    if (!active) return;
    const entry = handler;
    stack.push(entry);
    if (stack.length === 1) window.addEventListener("keydown", onKeyDown);
    return () => {
      const index = stack.lastIndexOf(entry);
      if (index !== -1) stack.splice(index, 1);
      if (stack.length === 0) window.removeEventListener("keydown", onKeyDown);
    };
  }, [active]);
}
