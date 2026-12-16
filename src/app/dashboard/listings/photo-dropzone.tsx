"use client";

import { useEffect, useRef, useState } from "react";
import { compressImage } from "./compress-image";
import { assertValidUpload } from "@/lib/upload-validation";
import { showToast } from "../toast";

type PickedFile = {
  id: string;
  file: File;
  url: string;
};

export function PhotoDropzone({ name = "images" }: { name?: string }) {
  const pickerRef = useRef<HTMLInputElement>(null);
  const submitInputRef = useRef<HTMLInputElement>(null);
  const [files, setFiles] = useState<PickedFile[]>([]);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [compressing, setCompressing] = useState(false);
  const inputId = `${name}-input`;

  // Keep the real (submitted) file input's FileList in sync with the
  // reorderable preview list, so form submission respects the chosen order.
  useEffect(() => {
    if (!submitInputRef.current) return;

    const dataTransfer = new DataTransfer();
    files.forEach((f) => dataTransfer.items.add(f.file));
    submitInputRef.current.files = dataTransfer.files;
  }, [files]);

  useEffect(() => {
    return () => {
      files.forEach((f) => URL.revokeObjectURL(f.url));
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function handlePick(e: React.ChangeEvent<HTMLInputElement>) {
    const picked = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (picked.length === 0) return;

    setCompressing(true);

    const compressed = await Promise.all(picked.map(compressImage));

    // Refused here, at picking, rather than after the object is saved: a
    // file this browser couldn't turn into JPEG/PNG/WEBP/GIF, or one too big.
    const accepted: File[] = [];
    const refused: string[] = [];
    for (const file of compressed) {
      try {
        assertValidUpload(file, "listing-image");
        accepted.push(file);
      } catch {
        refused.push(file.name);
      }
    }
    if (refused.length > 0) {
      showToast(
        `Neįkelta: ${refused.join(", ")}. Leidžiami JPG, PNG, WEBP arba GIF iki 20 MB.`,
        "error",
        { durationMs: 6000 },
      );
    }

    setFiles((prev) => [
      ...prev,
      ...accepted.map((file) => ({
        id: `${crypto.randomUUID()}`,
        file,
        url: URL.createObjectURL(file),
      })),
    ]);

    setCompressing(false);
  }

  function removeFile(id: string) {
    setFiles((prev) => {
      const target = prev.find((f) => f.id === id);
      if (target) URL.revokeObjectURL(target.url);
      return prev.filter((f) => f.id !== id);
    });
  }

  function moveFile(index: number, direction: -1 | 1) {
    setFiles((prev) => {
      const target = index + direction;
      if (target < 0 || target >= prev.length) return prev;

      const next = [...prev];
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  }

  function handleDrop(index: number) {
    setFiles((prev) => {
      if (dragIndex === null || dragIndex === index) return prev;

      const next = [...prev];
      const [moved] = next.splice(dragIndex, 1);
      next.splice(index, 0, moved);
      return next;
    });
    setDragIndex(null);
  }

  return (
    <div>
      <label
        htmlFor={inputId}
        className={`flex flex-col items-center justify-center gap-2 rounded-xl border-2 border-dashed border-navy-300 bg-white px-6 py-10 text-center transition-colors ${
          compressing
            ? "pointer-events-none opacity-60"
            : "cursor-pointer hover:border-navy-500 hover:bg-navy-50"
        }`}
      >
        <div className="flex h-11 w-11 items-center justify-center rounded-full bg-navy-100 text-navy-700">
          <svg
            viewBox="0 0 24 24"
            fill="none"
            strokeWidth={1.8}
            stroke="currentColor"
            className="h-5 w-5"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              d="M12 16V4m0 0 4 4m-4-4-4 4M4 16v2a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-2"
            />
          </svg>
        </div>

        <span className="text-sm font-semibold text-navy-900">
          {compressing ? "Spaudžiama..." : "Spausk, kad pridėtum nuotraukas"}
        </span>
        <span className="text-xs text-navy-950/40">
          Gali pasirinkti kelias vienu metu (JPG, PNG) — automatiškai
          suspaudžiamos. Pirma nuotrauka bus rodoma kaip pagrindinė.
        </span>
      </label>

      <input
        ref={pickerRef}
        id={inputId}
        type="file"
        accept="image/jpeg,image/png,image/webp,image/gif,image/heic,image/heif,.heic,.heif"
        multiple
        className="hidden"
        onChange={handlePick}
      />

      {/* Actual field submitted with the form — kept in sync with `files`. */}
      <input ref={submitInputRef} type="file" name={name} multiple className="hidden" />

      {files.length > 0 && (
        <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
          {files.map((f, index) => (
            <div
              key={f.id}
              draggable
              onDragStart={() => setDragIndex(index)}
              onDragOver={(e) => e.preventDefault()}
              onDrop={() => handleDrop(index)}
              className="group relative cursor-grab overflow-hidden rounded-xl border border-navy-900/10 active:cursor-grabbing"
            >
              {/* eslint-disable-next-line @next/next/no-img-element -- local object URL, not an optimizable Next asset */}
              <img
                src={f.url}
                alt=""
                className="aspect-square w-full object-cover"
              />

              {index === 0 && (
                <span className="badge absolute bottom-1 left-1 bg-navy-900 text-white">
                  Pagrindinė
                </span>
              )}

              <button
                aria-label="Pašalinti nuotrauką"
                type="button"
                onClick={() => removeFile(f.id)}
                className="absolute right-1 top-1 rounded-full bg-navy-950/70 px-2 py-1 text-xs text-white hover:bg-navy-950/90"
              >
                ✕
              </button>

              <div className="absolute bottom-1 right-1 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100">
                <button
                  type="button"
                  onClick={() => moveFile(index, -1)}
                  disabled={index === 0}
                  className="rounded-full bg-navy-950/70 px-1.5 py-0.5 text-xs text-white hover:bg-navy-950/90 disabled:opacity-30"
                  aria-label="Perkelti kairėn"
                >
                  ←
                </button>
                <button
                  type="button"
                  onClick={() => moveFile(index, 1)}
                  disabled={index === files.length - 1}
                  className="rounded-full bg-navy-950/70 px-1.5 py-0.5 text-xs text-white hover:bg-navy-950/90 disabled:opacity-30"
                  aria-label="Perkelti dešinėn"
                >
                  →
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
