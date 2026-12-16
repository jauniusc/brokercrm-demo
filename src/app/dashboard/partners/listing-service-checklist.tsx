"use client";

import { Select } from "@/app/dashboard/select";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { setListingServiceItem } from "./actions";
import { SERVICE_CATEGORIES } from "./partner-constants";
import { showToast } from "../toast";
import type { Partner } from "./partners-manager";

type ItemState = { done: boolean; partnerId: string | null };

function keyFor(category: string, item: string) {
  return `${category}:${item}`;
}

export function ListingServiceChecklist({
  listingId,
  initialItems,
  partners,
}: {
  listingId: string;
  initialItems: Record<string, ItemState>;
  partners: Partner[];
}) {
  const router = useRouter();
  const [items, setItems] = useState(initialItems);
  const [openCategory, setOpenCategory] = useState<string | null>(null);

  function commit(category: string, item: string, next: ItemState) {
    const key = keyFor(category, item);
    const previous = items[key];
    setItems((prev) => ({ ...prev, [key]: next }));

    const formData = new FormData();
    formData.set("listing_id", listingId);
    formData.set("category", category);
    formData.set("item", item);
    formData.set("done", String(next.done));
    if (next.partnerId) formData.set("partner_id", next.partnerId);

    setListingServiceItem(formData).then((result) => {
      if (result?.error) {
        // Put the checkbox back — the change wasn't saved.
        setItems((prev) => ({ ...prev, [key]: previous ?? { done: false, partnerId: null } }));
        showToast(result.error, "error");
        return;
      }
      router.refresh();
    });
  }

  return (
    <div className="space-y-2">
      {SERVICE_CATEGORIES.map(({ category, items: categoryItems }) => {
        const doneCount = categoryItems.filter((item) => items[keyFor(category, item)]?.done).length;
        const isOpen = openCategory === category;

        return (
          <div key={category} className="rounded-lg border border-navy-900/10">
            <button
              type="button"
              onClick={() => setOpenCategory((cur) => (cur === category ? null : category))}
              className="flex w-full items-center justify-between gap-2 px-3 py-2 text-left text-sm font-medium text-navy-950"
            >
              <span>{category}</span>
              <span className="text-xs font-normal text-navy-950/40">
                {doneCount}/{categoryItems.length}
              </span>
            </button>

            {isOpen && (
              <div className="space-y-2 border-t border-navy-900/[0.06] p-3">
                {categoryItems.map((item) => {
                  const state = items[keyFor(category, item)] ?? { done: false, partnerId: null };
                  const assignedPartner = partners.find((p) => p.id === state.partnerId);

                  return (
                    <div key={item} className="flex flex-wrap items-center gap-2 text-sm">
                      <input
                        type="checkbox"
                        checked={state.done}
                        onChange={(e) => commit(category, item, { ...state, done: e.target.checked })}
                        className="h-4 w-4 shrink-0"
                      />
                      <span className="min-w-0 flex-1 text-navy-950/80">{item}</span>
                      <Select
                        value={state.partnerId ?? ""}
                        onChange={(e) =>
                          commit(category, item, { ...state, partnerId: e.target.value || null })
                        }
                        className="field-input w-auto text-xs"
                      >
                        <option value="">— partneris —</option>
                        {partners.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.name}
                          </option>
                        ))}
                      </Select>
                      {assignedPartner?.email && (
                        <a
                          href={`mailto:${assignedPartner.email}?subject=${encodeURIComponent(
                            `Užklausa: ${item}`,
                          )}&body=${encodeURIComponent(
                            `Sveiki, ${assignedPartner.name},\n\nNorėčiau užsakyti: ${item}.\n\nPagarbiai,`,
                          )}`}
                          className="text-xs text-navy-950/50 hover:text-navy-950 hover:underline"
                        >
                          ✉️
                        </a>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
