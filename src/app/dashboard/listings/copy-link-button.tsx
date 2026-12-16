"use client";

import { useState } from "react";

export function CopyLinkButton({ url }: { url: string }) {
  const [copied, setCopied] = useState(false);

  async function handleCopy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Clipboard API unavailable — user can still select the text manually.
    }
  }

  return (
    <button
      type="button"
      onClick={handleCopy}
      className="btn-secondary"
    >
      {copied ? "Nukopijuota!" : "Kopijuoti nuorodą"}
    </button>
  );
}
