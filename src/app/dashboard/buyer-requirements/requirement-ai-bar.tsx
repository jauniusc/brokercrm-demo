"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { draftRequirementWithAi } from "./ai-actions";
import { showToast } from "../toast";

/**
 * "Šeima ieško 3 kambarių buto Žvėryne iki 250k, skubu" → a saved
 * requirement. Whatever the AI could not work out is listed underneath, so
 * the broker knows what to open and fill in.
 */
export function RequirementAiBar() {
  const router = useRouter();
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);

  async function run() {
    const text = prompt.trim();
    if (!text || busy) return;

    setBusy(true);
    setNote(null);
    try {
      const result = await draftRequirementWithAi(text);
      if ("error" in result) {
        showToast(result.error, "error");
        return;
      }

      setPrompt("");
      setNote(result.note);
      router.refresh();
      showToast(`Sukurta: ${result.title}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card p-2.5">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-sm">✨</span>
        <input
          type="text"
          value={prompt}
          onChange={(e) => setPrompt(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              run();
            }
          }}
          disabled={busy}
          placeholder="Parašyk žmogiškai: „šeima ieško 3 kambarių buto Žvėryne iki 250k, skubu, iki gruodžio“"
          className="h-9 min-w-40 flex-1 rounded-lg border border-navy-900/10 bg-white px-3 text-sm text-navy-950 transition placeholder:text-navy-950/35 focus:border-navy-500 focus:ring-2 focus:ring-navy-500/15 focus:outline-none"
        />
        <button
          type="button"
          onClick={run}
          disabled={busy || !prompt.trim()}
          className="filter-btn disabled:opacity-50"
        >
          {busy ? "Galvoja…" : "Sukurti su AI"}
        </button>
      </div>

      {note && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{note}</p>}
    </div>
  );
}
