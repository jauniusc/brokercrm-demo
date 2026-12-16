"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { draftTaskWithAi } from "./ai-actions";
import { createTask } from "./actions";
import { showToast } from "../toast";
import type { TaskPrefill } from "./task-modal";

/**
 * "rytoj 15 val. apžiūra su Petraičiais Kauno g. 15" → a saved task.
 * When the AI can't work out everything it needs, it says exactly what is
 * missing and the form opens pre-filled with the rest, so the broker only
 * fills the gap instead of typing it all again.
 */
export function AiTaskBar({ onNeedsDetails }: { onNeedsDetails: (prefill: TaskPrefill, question: string) => void }) {
  const router = useRouter();
  const [prompt, setPrompt] = useState("");
  const [busy, setBusy] = useState(false);
  const [question, setQuestion] = useState<string | null>(null);

  async function run() {
    const text = prompt.trim();
    if (!text || busy) return;

    setBusy(true);
    setQuestion(null);
    try {
      const result = await draftTaskWithAi(text);
      if ("error" in result) {
        showToast(result.error, "error");
        return;
      }

      const { draft, missing } = result;
      const prefill: TaskPrefill = {
        title: draft.title,
        task_type: draft.task_type,
        start: `${draft.date}T${draft.start}`,
        end: draft.end ? `${draft.date}T${draft.end}` : "",
        priority: draft.priority,
        location: draft.location,
        reminder_minutes: draft.reminder_minutes,
        client_id: draft.client_id,
        partner_id: draft.partner_id,
        listing_id: draft.listing_id,
      };

      // Something essential is unclear — ask for it instead of saving a
      // half-guessed task.
      if (missing.length > 0 || !draft.title) {
        const text =
          result.question ?? "Ne visi duomenys buvo užpildyti — papildykite trūkstamus laukus.";
        setQuestion(text);
        onNeedsDetails(prefill, text);
        return;
      }

      const formData = new FormData();
      formData.set("title", draft.title);
      formData.set("start_time", `${draft.date}T${draft.start}`);
      if (draft.end) formData.set("end_time", `${draft.date}T${draft.end}`);
      formData.set("priority", draft.priority);
      if (draft.task_type) formData.set("task_type", draft.task_type);
      if (draft.location) formData.set("location", draft.location);
      if (draft.reminder_minutes !== null) formData.set("reminder_minutes", String(draft.reminder_minutes));
      if (draft.client_id) formData.set("client_id", draft.client_id);
      if (draft.partner_id) formData.set("partner_id", draft.partner_id);
      if (draft.listing_id) formData.set("listing_id", draft.listing_id);

      const saved = await createTask(formData);
      if (saved?.error) {
        showToast(saved.error, "error");
        return;
      }

      setPrompt("");
      router.refresh();
      showToast(`Sukurta: ${draft.title}`);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="card shrink-0 p-2.5">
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
          placeholder="Parašyk žmogiškai: „rytoj 15 val. apžiūra su Petraičiais Kauno g. 15, priminti prieš valandą“"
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

      {question && (
        <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{question}</p>
      )}
    </div>
  );
}
