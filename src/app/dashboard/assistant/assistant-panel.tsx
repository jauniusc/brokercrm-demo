"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  askAssistant,
  resolveAssistantActions,
  type AssistantResponse,
  type AssistantTurn,
  type PendingAction,
} from "./actions";
import { useEscapeKey } from "../use-escape-key";

type Bubble = {
  id: number;
  role: "user" | "assistant" | "error" | "done";
  text: string;
};

const SUGGESTIONS = [
  "Ką turiu nuveikti šiandien?",
  "Kiek komiso uždirbau šį mėnesį?",
  "Sukurk užduotį rytoj 10:00 — apžiūra",
  "Pažymėk visas šiandienos užduotis atliktomis",
  "Parašyk laišką klientui apie kainos sumažinimą",
];

const BUBBLE_CLASSES: Record<Bubble["role"], string> = {
  user: "ml-auto bg-navy-900 text-white",
  assistant: "bg-navy-50 text-navy-950",
  error: "bg-red-50 text-red-700",
  done: "bg-emerald-50 text-emerald-800",
};

// The assistant lives in a drawer over whatever page the broker is on, so
// it can act on what they're looking at without making them leave it.
export function AssistantPanel() {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  useEscapeKey(() => setOpen(false), open);
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [history, setHistory] = useState<AssistantTurn[]>([]);
  const [pending, setPending] = useState<PendingAction[]>([]);
  // Proposals the broker unticked on the card; everything else is approved.
  const [skipped, setSkipped] = useState<Set<string>>(new Set());
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const nextId = useRef(1);
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ block: "end" });
  }, [bubbles, pending, busy]);

  function push(role: Bubble["role"], text: string) {
    if (!text.trim()) return;
    setBubbles((current) => [...current, { id: nextId.current++, role, text: text.trim() }]);
  }

  function apply(result: AssistantResponse) {
    if (result.history) setHistory(result.history);
    if (result.done?.length) push("done", result.done.map((line) => `✓ ${line}`).join("\n"));
    if (result.reply) push("assistant", result.reply);
    if (result.error) push("error", result.error);
    setPending(result.pending ?? []);
    setSkipped(new Set());
  }

  async function send(text: string) {
    if (busy || !text.trim()) return;
    push("user", text);
    setInput("");
    setBusy(true);
    try {
      apply(await askAssistant(text, history));
    } catch {
      push("error", "Nepavyko susisiekti su asistentu.");
    } finally {
      setBusy(false);
    }
  }

  // Approves the ticked proposals and rejects the rest in one round-trip;
  // rejecting all of them is the same call with nothing approved.
  async function resolve(approveTicked: boolean) {
    if (pending.length === 0 || busy) return;
    setBusy(true);
    const approved = approveTicked ? pending.filter((a) => !skipped.has(a.id)).map((a) => a.id) : [];
    setPending([]);
    if (approved.length === 0) push("user", "Ne, šito nedaryk.");
    try {
      const result = await resolveAssistantActions(approved, history);
      apply(result);
      // The changes landed in the database — refresh whatever page is open
      // behind the drawer so its lists show them.
      if (result.done?.length) router.refresh();
    } catch {
      push("error", "Nepavyko įvykdyti veiksmų.");
    } finally {
      setBusy(false);
    }
  }

  function toggle(id: string) {
    setSkipped((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  const approvedCount = pending.filter((a) => !skipped.has(a.id)).length;
  const anyDestructive = pending.some((a) => a.destructive && !skipped.has(a.id));

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        className="fixed right-4 bottom-4 z-40 inline-flex items-center gap-2 rounded-full bg-navy-900 px-4 py-3 text-sm font-semibold text-white shadow-lg shadow-navy-950/20 transition-colors hover:bg-navy-800"
      >
        ✨ Asistentas
      </button>
    );
  }

  return (
    <div className="fixed inset-0 z-50 flex justify-end">
      <div className="absolute inset-0 bg-black/30" onClick={() => setOpen(false)} />

      <aside className="relative z-10 flex h-full w-full flex-col bg-white shadow-2xl sm:m-3 sm:h-[calc(100%-1.5rem)] sm:w-[26rem] sm:rounded-2xl">
        <div className="flex shrink-0 items-center justify-between border-b border-navy-900/[0.08] px-4 py-3">
          <div>
            <p className="text-sm font-semibold text-navy-950">✨ Asistentas</p>
            <p className="text-[11px] text-navy-950/50">Klausk arba liepk — keitimus patvirtinsi pats</p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="Uždaryti"
            className="rounded-full px-2 py-1 text-navy-950/40 transition-colors hover:bg-navy-50 hover:text-navy-950"
          >
            ✕
          </button>
        </div>

        <div className="min-h-0 flex-1 space-y-2 overflow-y-auto px-4 py-3">
          {bubbles.length === 0 && !busy && (
            <div className="space-y-2">
              <p className="text-xs text-navy-950/50">Pavyzdžiui:</p>
              {SUGGESTIONS.map((suggestion) => (
                <button
                  key={suggestion}
                  type="button"
                  onClick={() => send(suggestion)}
                  className="block w-full rounded-xl border border-navy-900/10 px-3 py-2 text-left text-xs text-navy-950/70 transition-colors hover:bg-navy-50"
                >
                  {suggestion}
                </button>
              ))}
            </div>
          )}

          {bubbles.map((bubble) => (
            <p
              key={bubble.id}
              className={`max-w-[85%] rounded-2xl px-3 py-2 text-sm whitespace-pre-wrap ${BUBBLE_CLASSES[bubble.role]}`}
            >
              {bubble.text}
            </p>
          ))}

          {pending.length > 0 && (
            // A delete can't be undone, so a card that includes one is red
            // rather than amber.
            <div
              className={`rounded-2xl border p-3 ${
                anyDestructive ? "border-red-200 bg-red-50" : "border-amber-200 bg-amber-50"
              }`}
            >
              <p className={`text-xs font-semibold ${anyDestructive ? "text-red-900" : "text-amber-900"}`}>
                {pending.length === 1 ? "Patvirtink veiksmą" : `Patvirtink veiksmus (${pending.length})`}
              </p>
              <ul className="mt-2 space-y-2">
                {pending.map((action) => (
                  <li key={action.id}>
                    <label className="flex cursor-pointer items-start gap-2">
                      {pending.length > 1 && (
                        <input
                          type="checkbox"
                          checked={!skipped.has(action.id)}
                          onChange={() => toggle(action.id)}
                          disabled={busy}
                          className="mt-1 shrink-0"
                        />
                      )}
                      <span
                        className={`text-sm whitespace-pre-line ${
                          action.destructive ? "text-red-950" : "text-amber-950"
                        } ${skipped.has(action.id) ? "line-through opacity-50" : ""}`}
                      >
                        {action.summary}
                      </span>
                    </label>
                  </li>
                ))}
              </ul>
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  onClick={() => resolve(true)}
                  disabled={busy || approvedCount === 0}
                  className={`btn-sm disabled:opacity-60 ${anyDestructive ? "btn-danger" : "btn-primary"}`}
                >
                  {pending.length === 1
                    ? pending[0].destructive
                      ? "Ištrinti"
                      : "Patvirtinti"
                    : `Patvirtinti (${approvedCount})`}
                </button>
                <button
                  type="button"
                  onClick={() => resolve(false)}
                  disabled={busy}
                  className="btn-secondary btn-sm disabled:opacity-60"
                >
                  {pending.length === 1 ? "Atmesti" : "Atmesti visus"}
                </button>
              </div>
            </div>
          )}

          {busy && <p className="text-xs text-navy-950/40">Asistentas dirba…</p>}
          <div ref={bottomRef} />
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            send(input);
          }}
          className="flex shrink-0 items-end gap-2 border-t border-navy-900/[0.08] p-3"
        >
          <textarea
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                send(input);
              }
            }}
            rows={2}
            maxLength={4000}
            placeholder="Pvz. „sukurk užduotį rytoj 14:00 apžiūrai“"
            className="field-input min-h-0 flex-1 resize-none py-2 text-sm"
          />
          <button
            type="submit"
            disabled={busy || !input.trim()}
            className="btn-primary shrink-0 disabled:cursor-not-allowed disabled:opacity-60"
          >
            Siųsti
          </button>
        </form>
      </aside>
    </div>
  );
}
