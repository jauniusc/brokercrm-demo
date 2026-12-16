"use client";

import { Select } from "@/app/dashboard/select";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  createMunicipalityContact,
  updateMunicipalityContact,
  deleteMunicipalityContact,
} from "../municipalities/actions";
import { showToast } from "../toast";
import { ToastForm } from "../toast-form";
import { DeleteWithCodeButton } from "../delete-with-code-button";
import { ContactLine } from "../contact-links";
import { LITHUANIAN_MUNICIPALITIES } from "../municipalities/municipality-constants";
import type { RequestTemplate } from "./templates-library";
import { useDirtyClose } from "../use-dirty-close";
import { useEscapeKey } from "../use-escape-key";

export type MunicipalityContact = {
  id: string;
  municipality: string;
  department: string | null;
  contact_name: string | null;
  email: string | null;
  phone: string | null;
  notes: string | null;
  created_by?: string | null;
};

function ContactModal({
  contact,
  onClose,
}: {
  contact?: MunicipalityContact | null;
  onClose: () => void;
}) {
  const router = useRouter();
  const { onInput, requestClose } = useDirtyClose(onClose);
  useEscapeKey(requestClose);
  const isEdit = !!contact;
  const submittingRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function handleSubmit(formData: FormData) {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      const result = isEdit
        ? await updateMunicipalityContact(formData)
        : await createMunicipalityContact(formData);

      // Refused (e.g. not the author): keep the form open with what was typed.
      if (result?.error) {
        showToast(result.error, "error");
        return;
      }

      showToast(isEdit ? "Kontaktas atnaujintas" : "Kontaktas pridėtas");
      onClose();
      router.refresh();
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="absolute inset-0" onClick={requestClose} />
      <form
        action={handleSubmit}
        onInput={onInput}
        className="card relative z-10 w-full max-w-md space-y-4 p-6 max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-center justify-between">
          <p className="text-sm font-semibold text-navy-950">
            {isEdit ? "Redaguoti kontaktą" : "Naujas savivaldybės kontaktas"}
          </p>
          <button aria-label="Uždaryti" type="button" onClick={onClose} className="rounded-full px-2 py-1 text-sm text-navy-950/40 hover:bg-navy-50">
            ✕
          </button>
        </div>

        {isEdit && <input type="hidden" name="id" value={contact.id} />}

        <div>
          <label className="field-label">Savivaldybė</label>
          <Select name="municipality" required defaultValue={contact?.municipality ?? ""} className="field-input">
            <option value="" disabled>
              — pasirink —
            </option>
            {LITHUANIAN_MUNICIPALITIES.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </Select>
        </div>

        <div>
          <label className="field-label">Skyrius / institucija</label>
          <input
            type="text"
            name="department"
            placeholder="Registrų centras"
            defaultValue={contact?.department ?? ""}
            className="field-input"
          />
        </div>

        <div>
          <label className="field-label">Kontaktinis asmuo</label>
          <input type="text" name="contact_name" defaultValue={contact?.contact_name ?? ""} className="field-input" />
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="field-label">El. paštas</label>
            <input type="email" name="email" defaultValue={contact?.email ?? ""} className="field-input" />
          </div>
          <div>
            <label className="field-label">Telefonas</label>
            <input type="tel" name="phone" defaultValue={contact?.phone ?? ""} className="field-input" />
          </div>
        </div>

        <div>
          <label className="field-label">Pastabos</label>
          <textarea name="notes" rows={2} defaultValue={contact?.notes ?? ""} className="field-input" />
        </div>

        <div className="flex justify-end border-t border-navy-900/10 pt-4">
          <button type="submit" disabled={isSubmitting} className="btn-primary disabled:opacity-50">
            {isSubmitting ? "Saugoma..." : isEdit ? "Išsaugoti" : "Pridėti"}
          </button>
        </div>
      </form>
    </div>
  );
}

export function MunicipalityContactsManager({
  contacts,
  templates,
  currentUserId,
  isOwner,
}: {
  contacts: MunicipalityContact[];
  templates: RequestTemplate[];
  currentUserId: string;
  isOwner: boolean;
}) {
  const [search, setSearch] = useState("");
  const [activeTemplateId, setActiveTemplateId] = useState("");
  const [showContactModal, setShowContactModal] = useState(false);
  const [editingContact, setEditingContact] = useState<MunicipalityContact | null>(null);

  // Anyone adds contacts; only whoever added one, or the owner, edits or
  // removes it.
  const canManage = (contact: MunicipalityContact) => isOwner || contact.created_by === currentUserId;

  const activeTemplate = templates.find((t) => t.id === activeTemplateId) ?? null;

  const municipalitiesWithContacts = Array.from(new Set(contacts.map((c) => c.municipality))).sort();
  const filteredMunicipalities = municipalitiesWithContacts.filter((m) =>
    m.toLowerCase().includes(search.toLowerCase()),
  );

  function mailtoFor(contact: MunicipalityContact) {
    if (!activeTemplate || !contact.email) return undefined;
    return `mailto:${contact.email}?subject=${encodeURIComponent(activeTemplate.title)}&body=${encodeURIComponent(activeTemplate.body)}`;
  }

  return (
    <div className="card p-5">
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-navy-950">Savivaldybių kontaktai</p>
          <p className="text-xs text-navy-950/50">
            Pasirink aktyvų šabloną (iš &bdquo;Šablonai&ldquo; skirtuko), kad prie kontakto atsirastų paruoštas laiškas.
          </p>
        </div>
        <button type="button" onClick={() => setShowContactModal(true)} className="btn-primary btn-sm">
          + Naujas kontaktas
        </button>
      </div>

      <div className="mb-3 flex flex-wrap gap-2">
        <input
          type="text"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Ieškoti savivaldybės"
          className="filter-search"
        />
        <Select
          value={activeTemplateId}
          onChange={(e) => setActiveTemplateId(e.target.value)}
          className="filter-control"
        >
          <option value="">Aktyvus šablonas: nepasirinktas</option>
          {templates.map((t) => (
            <option key={t.id} value={t.id}>
              {t.title}
            </option>
          ))}
        </Select>
      </div>

      <div className="space-y-4">
        {filteredMunicipalities.map((municipality) => {
          const municipalityContacts = contacts.filter((c) => c.municipality === municipality);

          return (
            <div key={municipality}>
              <p className="mb-1.5 text-xs font-semibold tracking-wide text-navy-950/50 uppercase">
                {municipality}
              </p>
              <div className="space-y-2">
                {municipalityContacts.map((contact) => {
                  const href = mailtoFor(contact);
                  return (
                    <div
                      key={contact.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-navy-900/10 p-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-navy-950">
                          {contact.department ?? "—"}
                          {contact.contact_name && ` · ${contact.contact_name}`}
                        </p>
                        <p className="text-xs text-navy-950/50">
                          <ContactLine phone={contact.phone} email={contact.email} emailFirst />
                        </p>
                      </div>
                      <div className="flex shrink-0 items-center gap-2">
                        {href ? (
                          <a href={href} className="btn-secondary btn-sm">
                            ✉️ Siųsti
                          </a>
                        ) : (
                          contact.email && (
                            <span className="text-xs text-navy-950/30" title="Pasirink šabloną viršuje">
                              ✉️ Siųsti
                            </span>
                          )
                        )}
                        {canManage(contact) && (
                          <>
                            <button
                              type="button"
                              onClick={() => setEditingContact(contact)}
                              className="text-xs text-navy-950/60 hover:underline"
                            >
                              Redaguoti
                            </button>
                            <ToastForm action={deleteMunicipalityContact} successMessage="Kontaktas ištrintas">
                              <input type="hidden" name="id" value={contact.id} />
                              <DeleteWithCodeButton
                                confirmText="Bus negrįžtamai ištrintas šis kontaktas."
                                confirmValue={contact.contact_name ?? contact.department ?? municipality}
                                className="text-xs text-red-600 hover:underline"
                              >
                                Ištrinti
                              </DeleteWithCodeButton>
                            </ToastForm>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          );
        })}

        {filteredMunicipalities.length === 0 && (
          <p className="text-sm text-navy-950/40">
            {contacts.length === 0
              ? "Kontaktų dar nėra."
              : "Pagal paiešką savivaldybių nerasta."}
          </p>
        )}
      </div>

      {showContactModal && <ContactModal onClose={() => setShowContactModal(false)} />}
      {editingContact && (
        <ContactModal contact={editingContact} onClose={() => setEditingContact(null)} />
      )}
    </div>
  );
}
