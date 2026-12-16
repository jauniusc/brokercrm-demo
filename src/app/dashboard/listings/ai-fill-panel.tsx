"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { fillListingWithAi } from "./ai-actions";
import { AI_PROMPT_MAX_LENGTH, AI_COOLDOWN_SECONDS, AI_FILE_MAX_BYTES, AI_FILE_ACCEPT } from "./ai-limits";
import type { ListingFields } from "./listing-fields";

const AI_FILE_MAX_MB = Math.floor(AI_FILE_MAX_BYTES / (1024 * 1024));

type Message = { kind: "ok" | "warning" | "error"; text: string };

const MESSAGE_CLASSES: Record<Message["kind"], string> = {
  ok: "text-green-700",
  warning: "text-amber-700",
  error: "text-red-600",
};

export function AiFillPanel({
  formRef,
  onFilled,
}: {
  formRef: RefObject<HTMLFormElement | null>;
  onFilled: (values: ListingFields) => void;
}) {
  const [prompt, setPrompt] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Message | null>(null);
  const [cooldownLeft, setCooldownLeft] = useState(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (cooldownLeft <= 0) return;
    const timer = setTimeout(() => setCooldownLeft((s) => s - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldownLeft]);

  function pickFile(picked: File | null) {
    if (picked && picked.size > AI_FILE_MAX_BYTES) {
      setMessage({ kind: "error", text: `Failas per didelis — ne daugiau ${AI_FILE_MAX_MB} MB.` });
      if (fileInputRef.current) fileInputRef.current.value = "";
      return;
    }
    setFile(picked);
    setMessage(null);
  }

  async function run() {
    if (!formRef.current || (!prompt.trim() && !file) || busy || cooldownLeft > 0) return;

    const formData = new FormData(formRef.current);
    formData.delete("images");
    formData.set("ai_prompt", prompt);
    if (file) formData.set("ai_file", file);

    setBusy(true);
    setMessage(null);
    try {
      const result = await fillListingWithAi(formData);
      if (result.error) {
        setMessage({ kind: "error", text: result.error });
      } else if (result.values) {
        onFilled(result.values);
        setMessage(
          result.warning
            ? { kind: "warning", text: result.warning }
            : { kind: "ok", text: "Laukai užpildyti — peržiūrėkite prieš išsaugodami." },
        );
        setFile(null);
        if (fileInputRef.current) fileInputRef.current.value = "";
      }
    } catch {
      setMessage({ kind: "error", text: "Nepavyko užpildyti — pabandykite dar kartą." });
    } finally {
      setBusy(false);
      setCooldownLeft(AI_COOLDOWN_SECONDS);
    }
  }

  const disabled = busy || cooldownLeft > 0 || (!prompt.trim() && !file);

  return (
    <div className="space-y-2 rounded-2xl border border-indigo-200 bg-indigo-50/60 p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-navy-950">✨ Užpildyti su AI</p>
        <span className="text-xs text-navy-950/40">Google Gemini</span>
      </div>
      <p className="text-xs text-navy-950/55">
        Aprašykite objektą savais žodžiais, įklijuokite skelbimo tekstą arba įkelkite failą (PDF, Word,
        nuotrauka) — AI užpildys visus laukus, išskyrus nuotraukas. Jau užpildytus laukus pakeis tik tai,
        ką nurodysite.
      </p>
      <textarea
        rows={4}
        value={prompt}
        maxLength={AI_PROMPT_MAX_LENGTH}
        onChange={(e) => setPrompt(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
            e.preventDefault();
            run();
          }
        }}
        placeholder="Pvz.: 3 kambarių butas Vilniuje, Žirmūnų g. 14-25, 65 m², 5/9 aukštas, 2015 m. mūrinis, centrinis šildymas, balkonas, rūsys, parduodamas už 185 000 €."
        className="field-input bg-white"
      />
      <div className="flex items-center gap-2">
        <input
          ref={fileInputRef}
          type="file"
          accept={AI_FILE_ACCEPT}
          className="hidden"
          onChange={(e) => pickFile(e.target.files?.[0] ?? null)}
        />
        <button
          type="button"
          onClick={() => fileInputRef.current?.click()}
          className="btn-secondary btn-sm"
        >
          📎 Įkelti failą
        </button>
        {file && (
          <span className="flex items-center gap-1 truncate text-xs text-navy-950/60">
            {file.name}
            <button
              type="button"
              onClick={() => pickFile(null)}
              aria-label="Pašalinti failą"
              className="text-navy-950/40 hover:text-navy-950/70"
            >
              ✕
            </button>
          </span>
        )}
        {!file && <span className="text-xs text-navy-950/40">PDF, Word (.docx), TXT arba nuotrauka, iki {AI_FILE_MAX_MB} MB</span>}
      </div>
      {file && (
        <p className="text-xs text-amber-700">
          Viso failo turinys bus išsiųstas į Google Gemini. Neįkelkite dokumentų su svetimais
          asmens duomenimis (pvz. sutarčių su parašais ar asmens kodais) be reikalo.
        </p>
      )}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className={`text-xs ${message ? MESSAGE_CLASSES[message.kind] : "text-navy-950/40"}`}>
          {message?.text ?? (busy ? "AI pildo laukus..." : "Ctrl/⌘ + Enter — užpildyti")}
        </p>
        <div className="flex items-center gap-3">
          <span
            className={`text-xs ${prompt.length >= AI_PROMPT_MAX_LENGTH ? "text-red-600" : "text-navy-950/40"}`}
          >
            {prompt.length}/{AI_PROMPT_MAX_LENGTH}
          </span>
          <button
            type="button"
            onClick={run}
            disabled={disabled}
            className="btn-primary btn-sm disabled:cursor-not-allowed disabled:opacity-60"
          >
            {busy ? "Pildoma..." : cooldownLeft > 0 ? `Palaukite ${cooldownLeft} s` : "Užpildyti laukus"}
          </button>
        </div>
      </div>
    </div>
  );
}
