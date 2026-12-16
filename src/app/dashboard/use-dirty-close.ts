"use client";

import { useRef } from "react";

/**
 * For a modal with a form: closing it by a stray click on the backdrop or
 * by Escape after typing asks first, so a half-filled form isn't lost.
 * Spread `onInput` onto the <form>; call `requestClose()` wherever the
 * modal would otherwise just close.
 */
export function useDirtyClose(onClose: () => void, message = "Uždaryti? Įvesti duomenys nebus išsaugoti.") {
  const dirty = useRef(false);

  return {
    onInput: () => {
      dirty.current = true;
    },
    requestClose: () => {
      if (dirty.current && !window.confirm(message)) return;
      onClose();
    },
  };
}
