"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { showToast } from "../toast";
import { PhoneLink, EmailLink } from "../contact-links";
import { formatPhone, phoneSearchTerm } from "@/lib/phone";
import { createTask } from "../tasks/actions";
import { TASK_TYPES, TASK_TYPE_BADGE_CLASSES } from "../tasks/task-constants";
import { createContactGroup, setContactListings, setGroupOnContacts } from "./contact-actions";
import { draftContactWithAi } from "./contact-ai-actions";
import { QuickComment } from "./quick-comment";
import { nextZonedHour, zonedDateString, zonedDateTimeLocalValue } from "@/lib/time-zone";

const LIST_PAGE_SIZE = 200;

export type ContactListingOption = { id: string; label: string; thumbnailUrl?: string | null };

export type ContactRow = {
  id: string;
  name: string | null;
  company: string | null;
  photoUrl: string | null;
  types: string[];
  groups: string[];
  phone: string | null;
  email: string | null;
  address: string | null;
  comment: string | null;
  listingIds: string[];
  openTasks: number;
  totalTasks: number;
  /** Start of the next task that is still open, ISO. */
  nextTaskAt: string | null;
  hasRequirement: boolean;
  lastActivityLabel: string;
  lastActivityTitle: string | null;
  isShared: boolean;
  brokerName: string | null;
  canEdit: boolean;
};

/**
 * The colour of a contact's circle says how busy they are: blue when
 * nothing is planned, green with one open task, amber with more than one.
 */
function activityColor(openTasks: number) {
  if (openTasks === 0) return { bg: "#e0e9fb", text: "#1b3f7d", ring: "#3b73e8", label: "Užduočių nėra" };
  if (openTasks === 1) return { bg: "#dcf3e7", text: "#14532d", ring: "#16a34a", label: "1 aktyvi užduotis" };
  return { bg: "#fdefd6", text: "#7c3d0b", ring: "#ea9a1d", label: `${openTasks} aktyvios užduotys` };
}

function ContactAvatar({ row, size = 32 }: { row: ContactRow; size?: number }) {
  const color = activityColor(row.openTasks);
  const name = row.name ?? row.company ?? "?";

  if (row.photoUrl) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- small signed-URL thumbnail
      <img
        src={row.photoUrl}
        alt={name}
        loading="lazy"
        decoding="async"
        title={color.label}
        style={{ width: size, height: size, boxShadow: `0 0 0 2px ${color.ring}` }}
        className="shrink-0 rounded-full object-cover"
      />
    );
  }

  const parts = name.trim().split(/\s+/).filter(Boolean);
  const initials = ((parts[0]?.[0] ?? "?") + (parts[1]?.[0] ?? "")).toUpperCase();

  return (
    <span
      title={color.label}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.38,
        backgroundColor: color.bg,
        color: color.text,
        boxShadow: `0 0 0 2px ${color.ring}`,
      }}
      className="flex shrink-0 items-center justify-center rounded-full font-bold"
    >
      {initials}
    </span>
  );
}

/** Gmail's compose window, pre-filled — the quickest way to pass a contact on. */
function shareLinks(subject: string, body: string) {
  const encoded = `su=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return {
    gmail: `https://mail.google.com/mail/?view=cm&fs=1&${encoded}`,
    mailto: `mailto:?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`,
  };
}

function contactShareText(row: ContactRow, listingLabels: string[]) {
  const lines = [
    row.name ?? row.company ?? "Kontaktas",
    row.company && row.name ? row.company : null,
    row.phone ? `Tel.: ${formatPhone(row.phone)}` : null,
    row.email ? `El. paštas: ${row.email}` : null,
    row.address ? `Adresas: ${row.address}` : null,
    row.groups.length > 0 ? `Grupės: ${row.groups.join(", ")}` : null,
    listingLabels.length > 0 ? `NT objektai: ${listingLabels.join(", ")}` : null,
    row.comment ? `\n${row.comment}` : null,
  ].filter(Boolean);
  return lines.join("\n");
}

function useOutsideClose(onClose: () => void) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!ref.current?.contains(e.target as Node)) onClose();
    };
    window.addEventListener("mousedown", onDown);
    return () => window.removeEventListener("mousedown", onDown);
  }, [onClose]);
  return ref;
}

/** What a row shows when the pointer rests on it. */
function HoverCard({
  row,
  listingLabels,
  pos,
  onEnter,
  onLeave,
}: {
  row: ContactRow;
  listingLabels: string[];
  pos: { x: number; y: number };
  onEnter: () => void;
  onLeave: () => void;
}) {
  const color = activityColor(row.openTasks);
  const share = shareLinks(
    `Kontaktas: ${row.name ?? row.company ?? ""}`.trim(),
    contactShareText(row, listingLabels),
  );

  return (
    <div
      style={{ left: pos.x, top: pos.y }}
      onMouseEnter={onEnter}
      onMouseLeave={onLeave}
      className="pointer-events-auto fixed z-50 w-[320px] rounded-xl border border-navy-900/10 bg-white p-3.5 shadow-[0_12px_32px_rgba(15,23,42,0.18)]"
    >
      <div className="flex items-start gap-3">
        <ContactAvatar row={row} size={44} />
        <div className="min-w-0">
          <p className="truncate text-sm font-semibold text-navy-950">
            {row.name ?? row.company ?? "Be vardo"}
          </p>
          {row.company && row.name && (
            <p className="truncate text-xs text-navy-950/55">{row.company}</p>
          )}
          <p className="mt-0.5 text-[11px] font-medium" style={{ color: color.text }}>
            {color.label}
          </p>
        </div>
      </div>

      <div className="mt-3 space-y-1 border-t border-navy-900/[0.07] pt-2.5 text-xs text-navy-950/70">
        {row.phone && <p>📞 {formatPhone(row.phone)}</p>}
        {row.email && <p className="truncate">✉️ {row.email}</p>}
        {row.address && <p className="truncate">📍 {row.address}</p>}
        {listingLabels.length > 0 && (
          <p className="truncate">🏠 {listingLabels.join(", ")}</p>
        )}
        {row.groups.length > 0 && <p className="truncate">👥 {row.groups.join(", ")}</p>}
        {row.types.length > 0 && <p className="truncate">🏷️ {row.types.join(", ")}</p>}
        {row.hasRequirement && <p>🔎 Turi klientų poreikį</p>}
        <p className="text-navy-950/45">
          Užduotys: {row.openTasks} aktyv. / {row.totalTasks} iš viso · Veikla: {row.lastActivityLabel}
        </p>
        {row.comment && (
          <p className="line-clamp-3 border-t border-navy-900/[0.07] pt-1.5 text-navy-950/60">
            {row.comment}
          </p>
        )}
      </div>

      <div className="mt-2.5 flex flex-wrap items-center gap-1.5 border-t border-navy-900/[0.07] pt-2.5">
        <Link
          href={`/dashboard/clients/${row.id}`}
          className="rounded-md bg-navy-900 px-2 py-1 text-[11px] font-semibold text-white"
        >
          Atidaryti
        </Link>
        <a
          href={share.gmail}
          target="_blank"
          rel="noreferrer"
          className="rounded-md border border-navy-900/15 px-2 py-1 text-[11px] font-medium text-navy-950/70 hover:bg-navy-50"
        >
          ✉️ Gmail
        </a>
        <a
          href={share.mailto}
          className="rounded-md border border-navy-900/15 px-2 py-1 text-[11px] font-medium text-navy-950/70 hover:bg-navy-50"
        >
          El. paštas
        </a>
      </div>
    </div>
  );
}

/** Add a task to this contact without leaving the list. */
function QuickTask({ row, onDone }: { row: ContactRow; onDone: () => void }) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [type, setType] = useState("");
  const [date, setDate] = useState(() => zonedDateString());
  const [saving, setSaving] = useState(false);

  async function save() {
    const trimmed = title.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    try {
      const formData = new FormData();
      formData.set("title", trimmed);
      formData.set("start_time", `${date}T${zonedDateTimeLocalValue(nextZonedHour()).slice(11)}`);
      formData.set("priority", "medium");
      formData.set("client_id", row.id);
      if (type) formData.set("task_type", type);
      const result = await createTask(formData);
      if (result?.error) {
        showToast(result.error, "error");
        return;
      }
      showToast("Užduotis sukurta");
      onDone();
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="w-[260px] space-y-2">
      <p className="text-xs font-semibold text-navy-950">
        Nauja užduotis · {row.name ?? row.company}
      </p>
      <input
        type="text"
        autoFocus
        value={title}
        onChange={(e) => setTitle(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") {
            e.preventDefault();
            void save();
          }
        }}
        placeholder="Ką reikia padaryti?"
        className="field-input text-xs"
      />
      <div className="flex flex-wrap gap-1">
        {TASK_TYPES.map((t) => (
          <button
            key={t.value}
            type="button"
            onClick={() => setType((prev) => (prev === t.value ? "" : t.value))}
            className={`rounded-md px-2 py-1 text-[11px] font-semibold ${
              type === t.value ? TASK_TYPE_BADGE_CLASSES[t.value] : "bg-navy-50 text-navy-950/55"
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>
      <input
        type="date"
        value={date}
        onChange={(e) => setDate(e.target.value)}
        className="field-input text-xs"
      />
      <button
        type="button"
        onClick={save}
        disabled={saving || !title.trim()}
        className="btn-primary btn-sm w-full disabled:opacity-50"
      >
        {saving ? "Kuriama..." : "Sukurti užduotį"}
      </button>
    </div>
  );
}

/** Tie NT objects to this contact, straight from the list. */
function QuickObjects({
  row,
  listings,
  onDone,
}: {
  row: ContactRow;
  listings: ContactListingOption[];
  onDone: () => void;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<string[]>(row.listingIds);
  const [query, setQuery] = useState("");
  const [saving, setSaving] = useState(false);

  const filtered = query.trim()
    ? listings.filter((l) => l.label.toLowerCase().includes(query.trim().toLowerCase()))
    : listings;

  async function save() {
    setSaving(true);
    try {
      const result = await setContactListings(row.id, selected);
      if (result?.error) {
        showToast(result.error, "error");
        return;
      }
      showToast("Objektai išsaugoti");
      onDone();
      router.refresh();
    } finally {
      setSaving(false);
    }
  }

  return (
    <div className="w-[300px] space-y-2">
      <p className="text-xs font-semibold text-navy-950">NT objektai · {row.name ?? row.company}</p>
      <input
        type="text"
        autoFocus
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Ieškoti objekto"
        className="field-input text-xs"
      />
      <div className="max-h-52 space-y-0.5 overflow-y-auto">
        {filtered.map((listing) => {
          const checked = selected.includes(listing.id);
          return (
            <label
              key={listing.id}
              className="flex cursor-pointer items-center gap-2 rounded-lg px-1.5 py-1 text-xs hover:bg-navy-50"
            >
              <input
                type="checkbox"
                checked={checked}
                onChange={() =>
                  setSelected((prev) =>
                    checked ? prev.filter((id) => id !== listing.id) : [...prev, listing.id],
                  )
                }
                className="h-3.5 w-3.5"
              />
              <span className="min-w-0 flex-1 truncate text-navy-950">{listing.label}</span>
            </label>
          );
        })}
        {filtered.length === 0 && (
          <p className="px-2 py-3 text-center text-xs text-navy-950/40">Nieko nerasta.</p>
        )}
      </div>
      <button type="button" onClick={save} disabled={saving} className="btn-primary btn-sm w-full disabled:opacity-50">
        {saving ? "Saugoma..." : "Išsaugoti"}
      </button>
    </div>
  );
}

function Popover({
  pos,
  onClose,
  children,
}: {
  pos: { x: number; y: number };
  onClose: () => void;
  children: React.ReactNode;
}) {
  const ref = useOutsideClose(onClose);
  return (
    <>
      <div className="fixed inset-0 z-40" />
      <div
        ref={ref}
        style={{ left: Math.min(pos.x, (typeof window !== "undefined" ? window.innerWidth : 1200) - 330), top: pos.y }}
        className="fixed z-50 rounded-xl border border-navy-900/10 bg-white p-3 shadow-[0_12px_32px_rgba(15,23,42,0.18)]"
      >
        {children}
      </div>
    </>
  );
}

export function ContactsList({
  rows,
  listings,
  groupOptions,
  clientTypes,
  isOwner,
}: {
  rows: ContactRow[];
  listings: ContactListingOption[];
  groupOptions: string[];
  clientTypes: string[];
  isOwner: boolean;
}) {
  const router = useRouter();
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<string[]>([]);
  const [groupFilter, setGroupFilter] = useState<string[]>([]);
  const [onlyWithObject, setOnlyWithObject] = useState(false);
  const [onlyWithTasks, setOnlyWithTasks] = useState(false);
  const [onlyWithRequirement, setOnlyWithRequirement] = useState(false);
  const [taskFrom, setTaskFrom] = useState("");
  const [taskTo, setTaskTo] = useState("");
  const [filtersOpen, setFiltersOpen] = useState(false);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  // Rendered in steps: a few thousand contacts at once (desktop rows and
  // phone cards both) made the search box lag on every keystroke.
  const [visibleCount, setVisibleCount] = useState(LIST_PAGE_SIZE);
  const [groupAction, setGroupAction] = useState<{ x: number; y: number } | null>(null);
  const [newGroupName, setNewGroupName] = useState("");
  const [hover, setHover] = useState<{ row: ContactRow; pos: { x: number; y: number } } | null>(null);
  const [quick, setQuick] = useState<
    { kind: "task" | "objects" | "comment"; row: ContactRow; pos: { x: number; y: number } } | null
  >(null);

  const listingById = Object.fromEntries(listings.map((l) => [l.id, l]));
  const hoverTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => () => {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
  }, []);

  function openHover(row: ContactRow, target: HTMLElement) {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => {
      const rect = target.getBoundingClientRect();
      const x = Math.min(rect.left + 40, window.innerWidth - 340);
      const y = Math.min(Math.max(rect.top - 8, 8), window.innerHeight - 380);
      setHover({ row, pos: { x, y } });
    }, 350);
  }

  // Leaving the row doesn't shut the card at once: the pointer needs a
  // moment to travel onto it, or the links inside can never be clicked.
  function closeHover() {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
    hoverTimer.current = setTimeout(() => setHover(null), 260);
  }

  function keepHover() {
    if (hoverTimer.current) clearTimeout(hoverTimer.current);
  }

  const query = search.trim().toLowerCase();
  // A number is searched by its digits, so "8 612 34567", "+370 612 34567"
  // and "61234567" all find the same contact however it was typed in.
  const phoneQuery = phoneSearchTerm(search);

  const filtered = rows.filter((row) => {
    if (query) {
      const haystack = `${row.name ?? ""} ${row.company ?? ""} ${row.phone ?? ""} ${row.email ?? ""}`.toLowerCase();
      const phoneDigits = (row.phone ?? "").replace(/\D/g, "");
      const phoneHit = Boolean(phoneQuery && phoneDigits.includes(phoneQuery));
      if (!haystack.includes(query) && !phoneHit) return false;
    }
    if (typeFilter.length > 0 && !row.types.some((t) => typeFilter.includes(t))) return false;
    if (groupFilter.length > 0 && !row.groups.some((g) => groupFilter.includes(g))) return false;
    if (onlyWithObject && row.listingIds.length === 0) return false;
    if (onlyWithTasks && row.openTasks === 0) return false;
    if (onlyWithRequirement && !row.hasRequirement) return false;
    if (taskFrom || taskTo) {
      if (!row.nextTaskAt) return false;
      const day = row.nextTaskAt.slice(0, 10);
      if (taskFrom && day < taskFrom) return false;
      if (taskTo && day > taskTo) return false;
    }
    return true;
  });

  const shown = filtered.slice(0, visibleCount);
  const hiddenCount = filtered.length - shown.length;

  function toggleIn(list: string[], value: string) {
    return list.includes(value) ? list.filter((v) => v !== value) : [...list, value];
  }

  async function applyGroup(group: string, mode: "add" | "remove") {
    const result = await setGroupOnContacts(selectedIds, group, mode);
    if (result?.error) {
      showToast(result.error, "error");
      return;
    }
    showToast(mode === "add" ? `Pridėta į „${group}“` : `Pašalinta iš „${group}“`);
    setGroupAction(null);
    setSelectedIds([]);
    router.refresh();
  }

  async function createGroupAndApply() {
    const name = newGroupName.trim();
    if (!name) return;
    const created = await createContactGroup(name);
    if (created?.error) {
      showToast(created.error, "error");
      return;
    }
    setNewGroupName("");
    await applyGroup(name, "add");
  }

  const activeFilterCount =
    typeFilter.length +
    groupFilter.length +
    (onlyWithObject ? 1 : 0) +
    (onlyWithTasks ? 1 : 0) +
    (onlyWithRequirement ? 1 : 0) +
    (taskFrom ? 1 : 0) +
    (taskTo ? 1 : 0);

  const gridColumns = isOwner
    ? "grid-cols-[28px_minmax(150px,1.6fr)_minmax(110px,1.1fr)_minmax(110px,1fr)_minmax(120px,1.1fr)_84px_86px_minmax(90px,0.9fr)_28px]"
    : "grid-cols-[28px_minmax(150px,1.6fr)_minmax(110px,1.1fr)_minmax(110px,1fr)_minmax(120px,1.1fr)_84px_86px_28px]";

  return (
    <div className="space-y-2.5" onScroll={closeHover}>
      <AiContactBar />

      <div className="card p-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Ieškoti pagal vardą, įmonę, tel. nr. ar el. paštą"
            className="filter-search"
          />
          <button
            type="button"
            onClick={() => setFiltersOpen((v) => !v)}
            className={`filter-control ${filtersOpen || activeFilterCount > 0 ? "border-navy-900 bg-navy-900 text-white" : ""}`}
          >
            Filtrai{activeFilterCount > 0 ? ` (${activeFilterCount})` : ""}
          </button>
          <Link href="/dashboard/clients/new" className="filter-btn">
            + Naujas kontaktas
          </Link>
        </div>

        {filtersOpen && (
          <div className="mt-2.5 space-y-2 border-t border-navy-900/[0.06] pt-2.5">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-navy-950/45">Tipas:</span>
              {clientTypes.map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => setTypeFilter((prev) => toggleIn(prev, t))}
                  className={`rounded-lg px-2 py-1 text-[11px] font-medium ${
                    typeFilter.includes(t) ? "bg-navy-900 text-white" : "bg-navy-50 text-navy-950/60"
                  }`}
                >
                  {t}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[11px] font-medium text-navy-950/45">Grupės:</span>
              {groupOptions.map((g) => (
                <button
                  key={g}
                  type="button"
                  onClick={() => setGroupFilter((prev) => toggleIn(prev, g))}
                  className={`rounded-lg px-2 py-1 text-[11px] font-medium ${
                    groupFilter.includes(g) ? "bg-navy-900 text-white" : "bg-navy-50 text-navy-950/60"
                  }`}
                >
                  {g}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <button
                type="button"
                onClick={() => setOnlyWithObject((v) => !v)}
                className={`rounded-lg px-2 py-1 text-[11px] font-medium ${
                  onlyWithObject ? "bg-navy-900 text-white" : "bg-navy-50 text-navy-950/60"
                }`}
              >
                🏠 Turi objektą
              </button>
              <button
                type="button"
                onClick={() => setOnlyWithTasks((v) => !v)}
                className={`rounded-lg px-2 py-1 text-[11px] font-medium ${
                  onlyWithTasks ? "bg-navy-900 text-white" : "bg-navy-50 text-navy-950/60"
                }`}
              >
                📝 Turi užduočių
              </button>
              <button
                type="button"
                onClick={() => setOnlyWithRequirement((v) => !v)}
                className={`rounded-lg px-2 py-1 text-[11px] font-medium ${
                  onlyWithRequirement ? "bg-navy-900 text-white" : "bg-navy-50 text-navy-950/60"
                }`}
              >
                🔎 Turi poreikį
              </button>
              <span className="text-[11px] text-navy-950/45">Užduotys nuo</span>
              <input
                type="date"
                value={taskFrom}
                onChange={(e) => setTaskFrom(e.target.value)}
                className="filter-control"
              />
              <span className="text-[11px] text-navy-950/45">iki</span>
              <input
                type="date"
                value={taskTo}
                onChange={(e) => setTaskTo(e.target.value)}
                className="filter-control"
              />
              {activeFilterCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setTypeFilter([]);
                    setGroupFilter([]);
                    setOnlyWithObject(false);
                    setOnlyWithTasks(false);
                    setOnlyWithRequirement(false);
                    setTaskFrom("");
                    setTaskTo("");
                  }}
                  className="filter-btn-ghost"
                >
                  Išvalyti
                </button>
              )}
            </div>
          </div>
        )}

        {selectedIds.length > 0 && (
          <div className="mt-2.5 flex flex-wrap items-center gap-2 border-t border-navy-900/[0.06] pt-2.5">
            <span className="text-xs font-medium text-navy-950/70">
              Pažymėta: {selectedIds.length}
            </span>
            <button
              type="button"
              onClick={(e) => setGroupAction({ x: e.clientX, y: e.clientY + 12 })}
              className="filter-btn"
            >
              Pridėti į grupę
            </button>
            <button type="button" onClick={() => setSelectedIds([])} className="filter-btn-ghost">
              Atžymėti
            </button>
          </div>
        )}
      </div>

      {filtered.length === 0 ? (
        <div className="card p-5 text-sm text-navy-950/45">
          {rows.length === 0
            ? "Kontaktų dar nėra. Sukurk pirmą mygtuku „+ Naujas kontaktas“ arba aprašyk žmogų AI laukelyje viršuje."
            : "Kontaktų pagal šiuos filtrus nerasta."}
        </div>
      ) : (
        <>
          {/* Desktop: one tight row per contact. */}
          <div className="hidden overflow-hidden rounded-xl border border-navy-900/[0.06] bg-navy-50/60 px-2 pb-1.5 lg:block">
            <div className={`grid ${gridColumns} gap-x-2 px-2 pt-2 pb-1 text-[11px] font-medium text-navy-950/45`}>
              <span />
              <span>Kontaktas</span>
              <span>NT objektai</span>
              <span>Grupės</span>
              <span>Ryšys</span>
              <span>Užduotys</span>
              <span>Veikla</span>
              {isOwner && <span>Brokeris</span>}
              <span />
            </div>

            <ul className="space-y-1">
              {shown.map((row) => (
                <li key={row.id}>
                  <div
                    className={`group relative grid ${gridColumns} items-center gap-x-2 rounded-lg border border-navy-900/[0.07] bg-white px-2 py-1.5 transition-colors hover:bg-navy-50/80`}
                    onMouseLeave={closeHover}
                  >
                    <input
                      type="checkbox"
                      checked={selectedIds.includes(row.id)}
                      onChange={() => setSelectedIds((prev) => toggleIn(prev, row.id))}
                      aria-label="Pažymėti kontaktą"
                      className="relative z-10 h-3.5 w-3.5"
                    />

                    <Link
                      href={`/dashboard/clients/${row.id}`}
                      className="flex min-w-0 items-center gap-2"
                    >
                      {/* Only the photo opens the hover card — passing over
                          the name on the way to click it shouldn't. */}
                      <span
                        className="shrink-0"
                        onMouseEnter={(e) => openHover(row, e.currentTarget)}
                        onMouseLeave={closeHover}
                      >
                        <ContactAvatar row={row} size={30} />
                      </span>
                      <span className="min-w-0">
                        <span
                          className={`block truncate text-[13px] font-semibold ${
                            row.name ? "text-navy-950" : "text-navy-950/40 italic"
                          }`}
                        >
                          {row.name ?? "Be vardo"}
                        </span>
                        {row.company && (
                          <span className="block truncate text-[11px] text-navy-950/50">{row.company}</span>
                        )}
                      </span>
                    </Link>

                    <button
                      type="button"
                      onClick={(e) =>
                        row.canEdit
                          ? setQuick({ kind: "objects", row, pos: { x: e.clientX, y: e.clientY + 10 } })
                          : undefined
                      }
                      title={row.canEdit ? "Priskirti NT objektą" : undefined}
                      className="relative z-10 min-w-0 truncate text-left text-[11px] text-navy-950/70"
                    >
                      {row.listingIds.length === 0 ? (
                        row.canEdit ? (
                          <span className="text-navy-950/30 group-hover:text-navy-950/60">+ Objektas</span>
                        ) : (
                          <span className="text-navy-950/25">—</span>
                        )
                      ) : (
                        <span className="truncate">
                          🏠 {listingById[row.listingIds[0]]?.label ?? "Objektas"}
                          {row.listingIds.length > 1 && ` +${row.listingIds.length - 1}`}
                        </span>
                      )}
                    </button>

                    <span className="min-w-0 truncate text-[11px] text-navy-950/60" title={row.groups.join(", ")}>
                      {row.groups.length > 0 ? row.groups.join(", ") : <span className="text-navy-950/25">—</span>}
                    </span>

                    <span className="min-w-0 text-[11px]">
                      {row.phone ? (
                        <PhoneLink phone={row.phone} className="relative z-10 block w-fit max-w-full truncate text-navy-950/80" />
                      ) : (
                        <span className="block text-navy-950/25">—</span>
                      )}
                      {row.email && (
                        <EmailLink email={row.email} className="relative z-10 block w-fit max-w-full truncate text-navy-950/45" />
                      )}
                    </span>

                    <button
                      type="button"
                      onClick={(e) => setQuick({ kind: "task", row, pos: { x: e.clientX, y: e.clientY + 10 } })}
                      title="Pridėti užduotį"
                      className="relative z-10 text-left text-[11px]"
                    >
                      {row.openTasks > 0 ? (
                        <span className="rounded-full bg-amber-50 px-1.5 py-0.5 font-semibold text-amber-700">
                          {row.openTasks} aktyv.
                        </span>
                      ) : (
                        <span className="text-navy-950/30 group-hover:text-navy-950/60">+ Užduotis</span>
                      )}
                    </button>

                    <span className="text-[11px] text-navy-950/55" title={row.lastActivityTitle ?? undefined}>
                      {row.lastActivityLabel}
                    </span>

                    {isOwner && (
                      <span className="min-w-0 truncate text-[11px] text-navy-950/55">
                        {row.brokerName ?? (row.isShared ? "Pasidalinta" : "—")}
                      </span>
                    )}

                    <span className="flex items-center justify-end gap-1">
                      {row.canEdit && (
                        <button
                          type="button"
                          onClick={(e) =>
                            setQuick({ kind: "comment", row, pos: { x: e.clientX - 280, y: e.clientY + 10 } })
                          }
                          title={row.comment ? "Redaguoti komentarą" : "Pridėti komentarą"}
                          className={`relative z-10 rounded px-1 text-[13px] leading-none transition ${
                            row.comment
                              ? "text-navy-950/45 hover:text-navy-950"
                              : "text-navy-950/0 group-hover:text-navy-950/30 hover:!text-navy-950"
                          }`}
                        >
                          💬
                        </button>
                      )}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          </div>

          {/* Phone: a card per contact. */}
          <ul className="space-y-2 lg:hidden">
            {shown.map((row) => (
              <li key={row.id}>
                <div className="relative rounded-xl border border-navy-900/10 bg-white p-3">
                  <Link href={`/dashboard/clients/${row.id}`} className="absolute inset-0 rounded-xl" />
                  <div className="flex items-start gap-2.5">
                    <ContactAvatar row={row} size={36} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-semibold text-navy-950">
                        {row.name ?? row.company ?? "Be vardo"}
                      </p>
                      {row.groups.length > 0 && (
                        <p className="truncate text-[11px] text-navy-950/55">{row.groups.join(", ")}</p>
                      )}
                      <p className="relative z-10 mt-1 flex w-fit max-w-full flex-wrap gap-x-3 text-xs text-navy-950/70">
                        {row.phone && <PhoneLink phone={row.phone} />}
                        {row.email && <EmailLink email={row.email} className="truncate" />}
                      </p>
                    </div>
                    {row.openTasks > 0 && (
                      <span className="shrink-0 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
                        {row.openTasks}
                      </span>
                    )}
                  </div>
                </div>
              </li>
            ))}
          </ul>

          {hiddenCount > 0 && (
            <div className="flex justify-center">
              <button
                type="button"
                onClick={() => setVisibleCount((n) => n + LIST_PAGE_SIZE)}
                className="btn-secondary btn-sm"
              >
                Rodyti daugiau ({hiddenCount})
              </button>
            </div>
          )}
        </>
      )}

      {hover && (
        <HoverCard
          row={hover.row}
          listingLabels={hover.row.listingIds.map((id) => listingById[id]?.label ?? "Objektas")}
          pos={hover.pos}
          onEnter={keepHover}
          onLeave={() => setHover(null)}
        />
      )}

      {quick && (
        <Popover pos={quick.pos} onClose={() => setQuick(null)}>
          {quick.kind === "task" ? (
            <QuickTask row={quick.row} onDone={() => setQuick(null)} />
          ) : quick.kind === "comment" ? (
            <QuickComment
              clientId={quick.row.id}
              comment={quick.row.comment}
              canEdit={quick.row.canEdit}
              variant="popover"
              onSaved={() => setQuick(null)}
            />
          ) : (
            <QuickObjects row={quick.row} listings={listings} onDone={() => setQuick(null)} />
          )}
        </Popover>
      )}

      {groupAction && (
        <Popover pos={groupAction} onClose={() => setGroupAction(null)}>
          <div className="w-[260px] space-y-2">
            <p className="text-xs font-semibold text-navy-950">
              Pridėti {selectedIds.length} kontaktus į grupę
            </p>
            <div className="max-h-52 space-y-0.5 overflow-y-auto">
              {groupOptions.map((g) => (
                <div key={g} className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => void applyGroup(g, "add")}
                    className="min-w-0 flex-1 truncate rounded-lg px-2 py-1 text-left text-xs text-navy-950 hover:bg-navy-50"
                  >
                    {g}
                  </button>
                  <button
                    aria-label="Pašalinti iš grupės"
                    type="button"
                    onClick={() => void applyGroup(g, "remove")}
                    title="Pašalinti iš grupės"
                    className="rounded px-1 text-[11px] text-navy-950/35 hover:text-red-600"
                  >
                    ✕
                  </button>
                </div>
              ))}
            </div>
            <div className="flex gap-1 border-t border-navy-900/[0.07] pt-2">
              <input
                type="text"
                value={newGroupName}
                onChange={(e) => setNewGroupName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") {
                    e.preventDefault();
                    void createGroupAndApply();
                  }
                }}
                placeholder="Nauja grupė"
                className="field-input min-w-0 flex-1 text-xs"
              />
              <button
                type="button"
                onClick={() => void createGroupAndApply()}
                disabled={!newGroupName.trim()}
                className="btn-secondary btn-sm shrink-0 disabled:opacity-50"
              >
                Sukurti
              </button>
            </div>
          </div>
        </Popover>
      )}
    </div>
  );
}

/** Free text in, a filled-in contact out. */
function AiContactBar() {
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
      const result = await draftContactWithAi(text);
      if ("error" in result) {
        showToast(result.error, "error");
        return;
      }
      setPrompt("");
      setNote(result.note);
      router.refresh();

      const tasks = result.created.reduce((sum, c) => sum + c.taskTitles.length, 0);
      const names = result.created.map((c) => c.name).join(", ");
      showToast(
        result.created.length === 1
          ? `Sukurta: ${names}${tasks > 0 ? ` · užduočių: ${tasks}` : ""}`
          : `Sukurta kontaktų: ${result.created.length} (${names})${tasks > 0 ? ` · užduočių: ${tasks}` : ""}`,
      );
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
              void run();
            }
          }}
          disabled={busy}
          placeholder="Pvz. „Jonas Petraitis, ūkininkas, Vilniaus r., 1–15 ha, tel. 861234567; ir Ona Kazlauskienė, tel. 860000000, paskambinti rytoj“"
          className="h-9 min-w-40 flex-1 rounded-lg border border-navy-900/10 bg-white px-3 text-sm text-navy-950 transition placeholder:text-navy-950/35 focus:border-navy-500 focus:ring-2 focus:ring-navy-500/15 focus:outline-none"
        />
        <button type="button" onClick={run} disabled={busy || !prompt.trim()} className="filter-btn disabled:opacity-50">
          {busy ? "Galvoja…" : "Sukurti su AI"}
        </button>
      </div>
      {note && <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-800">{note}</p>}
    </div>
  );
}
