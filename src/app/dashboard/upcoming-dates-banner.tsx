"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createTask } from "./tasks/actions";
import { showToast } from "./toast";

export type UpcomingDateItem = {
  id: string;
  label: string;
  days: number;
  kind: "birthday" | "anniversary";
};

function toDatetimeLocalValue(date: Date) {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

function dueDate(days: number) {
  const d = new Date();
  d.setDate(d.getDate() + Math.max(days, 0));
  d.setHours(9, 0, 0, 0);
  return d;
}

function dayLabel(days: number) {
  if (days === 0) return "Šiandien";
  if (days === 1) return "Rytoj";
  return `Po ${days} d.`;
}

export function UpcomingDatesBanner({ items }: { items: UpcomingDateItem[] }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [remindedIds, setRemindedIds] = useState<Set<string>>(new Set());

  if (items.length === 0) return null;

  async function remind(item: UpcomingDateItem) {
    const formData = new FormData();
    const verb = item.kind === "birthday" ? "Pasveikinti su gimtadieniu" : "Pasveikinti su sandorio metinėmis";
    formData.set("title", `${verb}: ${item.label}`);
    formData.set("start_time", toDatetimeLocalValue(dueDate(item.days)));

    const result = await createTask(formData);
    if (result?.error) return showToast(result.error, "error");
    setRemindedIds((prev) => new Set(prev).add(item.id));
    router.refresh();
    showToast("Priminimas sukurtas");
  }

  return (
    <div className="card shrink-0 p-3">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 text-left"
      >
        <span className="text-sm font-medium text-navy-950">
          🎉 Artėjančios datos — {items.length} {items.length === 1 ? "įrašas" : "įrašai"} per 14 d.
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
                {item.kind === "birthday" ? "🎂" : "🤝"} {item.label}
              </span>
              <span className="text-navy-950/40">{dayLabel(item.days)}</span>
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
