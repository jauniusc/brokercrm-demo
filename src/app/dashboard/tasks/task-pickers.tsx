"use client";

import { useEffect, useRef, useState } from "react";
import { Select } from "@/app/dashboard/select";
import { PARTNER_CATEGORIES } from "../partners/partner-constants";
import { ContactInitials } from "./task-fields";
import type { ContactOption, ListingOption } from "./task-constants";

const NEW_CONTACT = "__new__";

/**
 * Which way a dropdown should open. In a modal the picker often sits near
 * the bottom, where a list drawn downwards falls off the screen — so when
 * there is more room above than below, it opens upwards instead.
 */
function useDropDirection(open: boolean, ref: React.RefObject<HTMLDivElement | null>, height = 288) {
  const [up, setUp] = useState(false);

  useEffect(() => {
    if (!open || !ref.current) return;
    const rect = ref.current.getBoundingClientRect();
    const below = window.innerHeight - rect.bottom;
    setUp(below < height && rect.top > below);
  }, [open, ref, height]);

  return up;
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

function ListingThumb({ url, size = 28 }: { url?: string | null; size?: number }) {
  if (url) {
    return (
      // eslint-disable-next-line @next/next/no-img-element -- small signed-URL thumbnail
      <img
        src={url}
        alt=""
        loading="lazy"
        className="shrink-0 rounded-md object-cover ring-1 ring-navy-900/10"
        style={{ width: size * 1.35, height: size }}
      />
    );
  }
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-md bg-navy-100 text-xs"
      style={{ width: size * 1.35, height: size }}
    >
      🏠
    </span>
  );
}

function matches(label: string, query: string) {
  return label.toLowerCase().includes(query.trim().toLowerCase());
}

const SEARCH_INPUT_CLASS =
  "w-full rounded-lg border border-navy-900/10 px-3 py-2 text-sm focus:border-navy-500 focus:outline-none";

/**
 * Search box plus the NT objects to pick from. Used inside the dropdown of
 * ObjectPicker and on its own (ObjectList) where there's no room for a
 * dropdown inside a dropdown.
 */
function ObjectOptions({
  listings,
  value,
  onPick,
  large = false,
}: {
  listings: ListingOption[];
  value: string;
  onPick: (option: ListingOption | null) => void;
  large?: boolean;
}) {
  const [query, setQuery] = useState("");
  const filtered = query.trim() ? listings.filter((l) => matches(l.label, query)) : listings;

  return (
    <>
      <input
        type="text"
        autoFocus
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          // Enter takes the first match, so typing a street and Enter is enough.
          if (e.key === "Enter" && filtered[0]) {
            e.preventDefault();
            onPick(filtered[0]);
          }
        }}
        placeholder={`Ieškoti objekto${listings.length > 0 ? ` (${listings.length})` : ""}`}
        className={`${SEARCH_INPUT_CLASS} mb-1`}
      />
      <div className={large ? "max-h-[min(24rem,50vh)] overflow-y-auto" : ""}>
        {large && value && (
          <button
            type="button"
            onClick={() => onPick(null)}
            className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-sm text-navy-950/55 hover:bg-red-50 hover:text-red-700"
          >
            <span className="flex h-[30px] w-[40px] shrink-0 items-center justify-center rounded-md border border-dashed border-navy-900/15 text-xs">
              ✕
            </span>
            Be objekto
          </button>
        )}
        {filtered.length === 0 && (
          <p className="px-2 py-4 text-center text-sm text-navy-950/40">
            {listings.length === 0 ? "Objektų dar nėra." : "Nieko nerasta."}
          </p>
        )}
        {filtered.map((option) => (
          <button
            key={option.id}
            type="button"
            onClick={() => onPick(option)}
            className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-sm hover:bg-navy-50 ${
              option.id === value ? "bg-navy-50 font-medium" : ""
            }`}
          >
            <ListingThumb url={option.thumbnailUrl} size={30} />
            <span className="min-w-0 flex-1 truncate text-navy-950">{option.label}</span>
            {option.id === value && <span className="shrink-0 text-navy-900">✓</span>}
          </button>
        ))}
      </div>
    </>
  );
}

/** The object list open on its own — for a small popover, where a dropdown would be cut off. */
export function ObjectList({
  listings,
  value,
  onPick,
}: {
  listings: ListingOption[];
  value: string | null;
  onPick: (option: ListingOption | null) => void;
}) {
  return <ObjectOptions listings={listings} value={value ?? ""} onPick={onPick} large />;
}

/** The NT object a task is about, with the photo of the object itself. */
export function ObjectPicker({
  listings,
  defaultValue,
  name = "listing_id",
  onChange,
}: {
  listings: ListingOption[];
  defaultValue: string | null;
  name?: string;
  onChange?: (option: ListingOption | null) => void;
}) {
  const [value, setValue] = useState(defaultValue ?? "");
  const [open, setOpen] = useState(false);
  const boxRef = useOutsideClose(() => setOpen(false));
  const dropUp = useDropDirection(open, boxRef, 400);

  const selected = listings.find((l) => l.id === value) ?? null;

  function pick(option: ListingOption | null) {
    setValue(option?.id ?? "");
    setOpen(false);
    onChange?.(option);
  }

  return (
    <div ref={boxRef} className="relative">
      <input type="hidden" name={name} value={value} />
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center gap-2 rounded-xl border border-navy-900/10 bg-white px-2.5 py-2 text-left text-sm shadow-sm hover:border-navy-900/25"
      >
        <ListingThumb url={selected?.thumbnailUrl} />
        <span className={`min-w-0 flex-1 truncate ${selected ? "text-navy-950" : "text-navy-950/40"}`}>
          {selected?.label ?? "NT objektas (nebūtina)"}
        </span>
        {selected && (
          <span
            role="button"
            tabIndex={0}
            aria-label="Nuimti objektą"
            onClick={(e) => {
              e.stopPropagation();
              pick(null);
            }}
            onKeyDown={(e) => e.key === "Enter" && pick(null)}
            className="shrink-0 rounded px-1 text-xs text-navy-950/35 hover:text-navy-950"
          >
            ✕
          </span>
        )}
        <span className="shrink-0 text-xs text-navy-950/35">▼</span>
      </button>

      {open && (
        <div
          className={`absolute left-0 z-50 max-h-96 w-full min-w-72 overflow-y-auto rounded-xl border border-navy-900/10 bg-white p-1.5 shadow-xl ${
            dropUp ? "bottom-full mb-1" : "top-full mt-1"
          }`}
        >
          <ObjectOptions listings={listings} value={value} onPick={pick} />
        </div>
      )}
    </div>
  );
}

/** Search box plus clients and specialists to pick from; see ObjectOptions. */
function ContactOptions({
  contacts,
  value,
  onPick,
  onNew,
  large = false,
}: {
  contacts: ContactOption[];
  /** "client:<id>", "partner:<id>" or "". */
  value: string;
  onPick: (option: ContactOption | null) => void;
  onNew: () => void;
  large?: boolean;
}) {
  const [query, setQuery] = useState("");
  const filtered = query.trim() ? contacts.filter((c) => matches(c.label, query)) : contacts;

  return (
    <>
      <input
        type="text"
        autoFocus
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" && filtered[0]) {
            e.preventDefault();
            onPick(filtered[0]);
          }
        }}
        placeholder={`Ieškoti kontakto${contacts.length > 0 ? ` (${contacts.length})` : ""}`}
        className={`${SEARCH_INPUT_CLASS} mb-1`}
      />
      <div className={large ? "max-h-[min(24rem,50vh)] overflow-y-auto" : ""}>
        <button
          type="button"
          onClick={onNew}
          className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-sm font-medium text-navy-950/70 hover:bg-navy-50"
        >
          <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full border border-dashed border-navy-900/20 text-base">
            +
          </span>
          Sukurti naują kontaktą
        </button>
        {large && value && (
          <button
            type="button"
            onClick={() => onPick(null)}
            className="flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-sm text-navy-950/55 hover:bg-red-50 hover:text-red-700"
          >
            <span className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-full border border-dashed border-navy-900/15 text-xs">
              ✕
            </span>
            Be kontakto
          </button>
        )}
        {filtered.length === 0 && (
          <p className="px-2 py-4 text-center text-sm text-navy-950/40">
            {contacts.length === 0 ? "Kontaktų dar nėra." : "Nieko nerasta."}
          </p>
        )}
        {filtered.map((option) => {
          const key = `${option.kind}:${option.id}`;
          return (
            <button
              key={key}
              type="button"
              onClick={() => onPick(option)}
              className={`flex w-full items-center gap-2.5 rounded-lg px-2 py-2 text-left text-sm hover:bg-navy-50 ${
                key === value ? "bg-navy-50 font-medium" : ""
              }`}
            >
              <ContactInitials name={option.label} photoUrl={option.photoUrl} size={30} />
              <span className="min-w-0 flex-1 truncate text-navy-950">{option.label}</span>
              <span
                className={`shrink-0 rounded-full px-1.5 py-0.5 text-[10px] font-medium ${
                  option.kind === "client" ? "bg-sky-50 text-sky-700" : "bg-violet-50 text-violet-700"
                }`}
              >
                {option.kind === "client" ? "Klientas" : "Specialistas"}
              </span>
              {key === value && <span className="shrink-0 text-navy-900">✓</span>}
            </button>
          );
        })}
      </div>
    </>
  );
}

/** The contact list open on its own — for a small popover; see ObjectList. */
export function ContactList({
  clients,
  partners,
  clientId,
  partnerId,
  onPick,
  onNew,
}: {
  clients: ContactOption[];
  partners: ContactOption[];
  clientId: string | null;
  partnerId: string | null;
  onPick: (option: ContactOption | null) => void;
  onNew: () => void;
}) {
  const value = partnerId ? `partner:${partnerId}` : clientId ? `client:${clientId}` : "";
  return <ContactOptions contacts={[...clients, ...partners]} value={value} onPick={onPick} onNew={onNew} large />;
}

/**
 * One "who is this about" picker covering clients and specialists, so the
 * broker doesn't have to know which directory a person lives in — with
 * their photo, or their initials when they have none. Submits client_id and
 * partner_id (one of them empty) and, for a new person, contact_new_*.
 */
export function ContactPicker({
  clients,
  partners,
  defaultClientId,
  defaultPartnerId,
  defaultNew = false,
  onChange,
}: {
  clients: ContactOption[];
  partners: ContactOption[];
  defaultClientId: string | null;
  defaultPartnerId: string | null;
  /** Opens straight on the "new contact" fields. */
  defaultNew?: boolean;
  onChange?: (option: ContactOption | null) => void;
}) {
  const all = [...clients, ...partners];
  const [value, setValue] = useState(
    defaultNew
      ? NEW_CONTACT
      : defaultPartnerId
        ? `partner:${defaultPartnerId}`
        : defaultClientId
          ? `client:${defaultClientId}`
          : "",
  );
  const [open, setOpen] = useState(false);
  const [newType, setNewType] = useState<"client" | "partner">("client");
  const boxRef = useOutsideClose(() => setOpen(false));
  const dropUp = useDropDirection(open, boxRef, 400);

  const isNew = value === NEW_CONTACT;
  const [kind, id] = value.split(":");
  const selected = isNew ? null : (all.find((c) => c.kind === kind && c.id === id) ?? null);

  function pick(next: string, option: ContactOption | null) {
    setValue(next);
    setOpen(false);
    onChange?.(option);
  }

  return (
    <div className="space-y-2">
      <input type="hidden" name="client_id" value={!isNew && kind === "client" ? id : ""} />
      <input type="hidden" name="partner_id" value={!isNew && kind === "partner" ? id : ""} />
      <input type="hidden" name="contact_new_type" value={isNew ? newType : ""} />

      <div ref={boxRef} className="relative">
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          className="flex w-full items-center gap-2 rounded-xl border border-navy-900/10 bg-white px-2.5 py-2 text-left text-sm shadow-sm hover:border-navy-900/25"
        >
          {selected ? (
            <ContactInitials name={selected.label} photoUrl={selected.photoUrl} size={26} />
          ) : (
            <span className="flex h-[26px] w-[26px] shrink-0 items-center justify-center rounded-full bg-navy-100 text-xs">
              👤
            </span>
          )}
          <span className={`min-w-0 flex-1 truncate ${selected || isNew ? "text-navy-950" : "text-navy-950/40"}`}>
            {isNew ? "Naujas kontaktas" : (selected?.label ?? "Klientas ar specialistas (nebūtina)")}
          </span>
          {(selected || isNew) && (
            <span
              role="button"
              tabIndex={0}
              aria-label="Nuimti kontaktą"
              onClick={(e) => {
                e.stopPropagation();
                pick("", null);
              }}
              onKeyDown={(e) => e.key === "Enter" && pick("", null)}
              className="shrink-0 rounded px-1 text-xs text-navy-950/35 hover:text-navy-950"
            >
              ✕
            </span>
          )}
          <span className="shrink-0 text-xs text-navy-950/35">▼</span>
        </button>

        {open && (
          <div
            className={`absolute left-0 z-50 max-h-96 w-full min-w-72 overflow-y-auto rounded-xl border border-navy-900/10 bg-white p-1.5 shadow-xl ${
              dropUp ? "bottom-full mb-1" : "top-full mt-1"
            }`}
          >
            <ContactOptions
              contacts={all}
              value={isNew ? "" : value}
              onPick={(option) => pick(option ? `${option.kind}:${option.id}` : "", option)}
              onNew={() => pick(NEW_CONTACT, null)}
            />
          </div>
        )}
      </div>

      {isNew && (
        <div className="space-y-2 rounded-xl border border-navy-900/10 bg-navy-50/60 p-3">
          <div className="flex gap-4 text-xs text-navy-950/70">
            <label className="flex items-center gap-1.5">
              <input
                type="radio"
                checked={newType === "client"}
                onChange={() => setNewType("client")}
                className="h-3.5 w-3.5"
              />
              Klientas
            </label>
            <label className="flex items-center gap-1.5">
              <input
                type="radio"
                checked={newType === "partner"}
                onChange={() => setNewType("partner")}
                className="h-3.5 w-3.5"
              />
              Specialistas
            </label>
          </div>

          <input
            type="text"
            name="contact_new_name"
            required
            placeholder={newType === "client" ? "Vardas Pavardė" : "Vardas Pavardė arba įmonė"}
            className="field-input"
          />
          <input type="tel" name="contact_new_phone" placeholder="Telefonas" className="field-input" />
          <input type="email" name="contact_new_email" placeholder="El. paštas" className="field-input" />
          {newType === "partner" && (
            <Select name="contact_new_category" required defaultValue="" className="field-input">
              <option value="" disabled>
                — specialisto kategorija —
              </option>
              {PARTNER_CATEGORIES.map((c) => (
                <option key={c} value={c}>
                  {c}
                </option>
              ))}
            </Select>
          )}
          <p className="text-xs text-navy-950/45">Kontaktas bus sukurtas ir priskirtas išsaugojus.</p>
        </div>
      )}
    </div>
  );
}

/** Documents copied from the agency's template library into this task. */
export function TemplatePicker({ templates }: { templates: { id: string; label: string }[] }) {
  const [selected, setSelected] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const boxRef = useOutsideClose(() => setOpen(false));
  const dropUp = useDropDirection(open, boxRef);

  if (templates.length === 0) return null;

  return (
    <div ref={boxRef} className="relative">
      {selected.map((id) => (
        <input key={id} type="hidden" name="template_ids" value={id} />
      ))}

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex w-full items-center justify-between gap-2 rounded-xl border border-dashed border-navy-900/20 px-3 py-2 text-left text-sm text-navy-950/60 hover:border-navy-900/40 hover:text-navy-950"
      >
        <span>
          📄 {selected.length > 0 ? `Pridėta dokumentų: ${selected.length}` : "Pridėti dokumentą iš šablonų"}
        </span>
        <span className="text-xs text-navy-950/35">▼</span>
      </button>

      {open && (
        <div
          className={`absolute left-0 z-50 max-h-64 w-full overflow-y-auto rounded-xl border border-navy-900/10 bg-white p-1 shadow-xl ${
            dropUp ? "bottom-full mb-1" : "top-full mt-1"
          }`}
        >
          {templates.map((template) => {
            const checked = selected.includes(template.id);
            return (
              <label
                key={template.id}
                className="flex cursor-pointer items-center gap-2 rounded-lg px-2 py-1.5 text-sm hover:bg-navy-50"
              >
                <input
                  type="checkbox"
                  checked={checked}
                  onChange={() =>
                    setSelected((prev) =>
                      checked ? prev.filter((id) => id !== template.id) : [...prev, template.id],
                    )
                  }
                  className="h-3.5 w-3.5"
                />
                <span className="min-w-0 flex-1 truncate text-navy-950">{template.label}</span>
              </label>
            );
          })}
          <p className="px-2 py-1.5 text-[11px] text-navy-950/40">
            Pasirinkti šablonai bus pridėti prie užduoties kaip dokumentai.
          </p>
        </div>
      )}
    </div>
  );
}
