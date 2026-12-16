"use client";

import { useRef, useState } from "react";

// Wraps a form action so a second click/tap can't fire it again while the
// first submission is still in flight. Uses a ref (not just state) because
// it must block synchronously — state alone updates too late to catch two
// clicks in quick succession, which is exactly how "created it twice"
// reports happen.
export function useGuardedAction<T extends (formData: FormData) => void | Promise<void>>(
  action: T,
) {
  const submittingRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function guardedAction(formData: FormData) {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      await action(formData);
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  return { guardedAction, isSubmitting };
}
