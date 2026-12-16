"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createTask } from "./tasks/actions";
import { showToast } from "./toast";

export type AttentionItem = {
  id: string;
  label: string;
  days: number;
  kind: "client" | "listing";
};

function tomorrowAt9() {
  const d = new Date();
  d.setDate(d.getDate() + 1);
  d.setHours(9, 0, 0, 0);
  return d;
}

function toDatetimeLocalValue(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

export function NeedsAttentionBanner({ items }: { items: AttentionItem[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [remindedIds, setRemindedIds] = useState<Set<string>>(new Set());

  if (items.length === 0) return null;

  async function remind(item: AttentionItem) {
    const formData = new FormData();
    formData.set("title", `Susisiekti: ${item.label}`);
    formData.set("start_time", toDatetimeLocalValue(tomorrowAt9()));
    if (item.kind === "client") formData.set("client_id", item.id);
    else formData.set("listing_id", item.id);

    const result = await createTask(formData);
    if (result?.error) return showToast(result.error, "error");
    setRemindedIds((prev) => new Set(prev).add(item.id));
    router.refresh();
    showToast("Priminimas sukurtas rytojui");
  }

  return (
    <div className="card shrink-0 p-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <span className="text-sm font-medium text-navy-950">
          ⚠️ Reikia dėmesio — {items.length} {items.length === 1 ? "įrašas" : "įrašai"} be aktyvumo 30+ d.
        </span>
        <span className="shrink-0 text-xs whitespace-nowrap text-navy-950/40">{open ? "Slėpti ▾" : "Peržiūrėti ▸"}</span>
      </button>

      {open && (
        <div className="mt-2 flex flex-wrap gap-2 border-t border-navy-900/[0.06] pt-2">
          {items.map((item) => (
            <div
              key={item.id}
              className="flex items-center gap-2 rounded-lg border border-navy-900/10 px-2.5 py-1.5 text-xs"
            >
              <span className="text-navy-950/70">
                {item.kind === "client" ? "👤" : "🏠"} {item.label}
              </span>
              <span className="text-navy-950/40">{item.days} d.</span>
              {remindedIds.has(item.id) ? (
                <span className="text-emerald-600">✓ Priminta</span>
              ) : (
                <button
                  type="button"
                  onClick={() => remind(item)}
                  className="font-medium text-navy-950/60 hover:text-navy-950 hover:underline"
                >
                  + Priminti
                </button>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
