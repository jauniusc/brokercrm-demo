"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { deleteListingDocument } from "./actions";
import { ToastForm } from "../toast-form";
import { addListingDocumentLink, deleteListingDocumentLink } from "./document-link-actions";
import { uploadDocumentToStorage } from "./upload-document-client";
import type { DocumentCategory, DocumentLink } from "./document-constants";
import type { ListingDocumentVersion } from "./get-listing-documents";
import { showToast } from "../toast";
import { ConfirmSubmitButton } from "./confirm-submit-button";

function uploadedOn(updatedAt: string | null) {
  return updatedAt ? new Date(updatedAt).toLocaleDateString("lt-LT") : null;
}

/**
 * The documents of one object. Every slot takes as many files as the deal
 * needs — several at once, and every upload is kept, so a "new version"
 * never overwrites what was there.
 */
export function ListingDocumentsManager({
  orgId,
  listingId,
  documents,
  links = {},
  canEdit,
  categories,
  title = "Dokumentai",
  description,
  layout = "list",
  collapsible = false,
}: {
  orgId: string;
  listingId: string;
  documents: Record<string, ListingDocumentVersion[]>;
  /** Google Drive links per slot, kept alongside (or instead of) files. */
  links?: Record<string, DocumentLink[]>;
  canEdit: boolean;
  categories: DocumentCategory[];
  title?: string;
  description?: string;
  /** "list" is the narrow column beside the photos; "grid" is the wide one. */
  layout?: "list" | "grid";
  collapsible?: boolean;
}) {
  const router = useRouter();
  const [uploading, setUploading] = useState<string | null>(null);
  const [open, setOpen] = useState(!collapsible);
  const fileInputRefs = useRef<Record<string, HTMLInputElement | null>>({});
  const [linkFormFor, setLinkFormFor] = useState<string | null>(null);
  const [linkUrl, setLinkUrl] = useState("");
  const [linkLabel, setLinkLabel] = useState("");
  const [savingLink, setSavingLink] = useState(false);

  const filled = categories.filter(
    (cat) => (documents[cat.value] ?? []).length > 0 || (links[cat.value] ?? []).length > 0,
  ).length;

  function openLinkForm(category: string) {
    setLinkFormFor((current) => (current === category ? null : category));
    setLinkUrl("");
    setLinkLabel("");
  }

  async function saveLink(category: string) {
    if (savingLink || !linkUrl.trim()) return;
    setSavingLink(true);
    try {
      const formData = new FormData();
      formData.set("listing_id", listingId);
      formData.set("category", category);
      formData.set("url", linkUrl);
      formData.set("label", linkLabel);
      const result = await addListingDocumentLink(formData);
      if (result.error) {
        showToast(result.error, "error");
        return;
      }
      setLinkFormFor(null);
      showToast("Nuoroda išsaugota");
      router.refresh();
    } finally {
      setSavingLink(false);
    }
  }

  async function removeLink(link: DocumentLink, label: string) {
    if (!window.confirm(`Pašalinti nuorodą iš „${label}"? Pats failas Google Drive liks.`)) return;
    const formData = new FormData();
    formData.set("id", link.id);
    formData.set("listing_id", listingId);
    const result = await deleteListingDocumentLink(formData);
    if (result.error) {
      showToast(result.error, "error");
      return;
    }
    showToast("Nuoroda pašalinta");
    router.refresh();
  }

  async function handleFileChange(category: string, files: FileList | null) {
    const chosen = Array.from(files ?? []);
    if (chosen.length === 0) return;

    setUploading(category);
    try {
      // One at a time: the storage client signs each upload separately, and
      // a failure halfway still leaves the earlier files saved.
      let saved = 0;
      for (const file of chosen) {
        await uploadDocumentToStorage(orgId, listingId, category, file);
        saved += 1;
      }
      router.refresh();
      showToast(saved === 1 ? "Dokumentas įkeltas" : `Įkelta dokumentų: ${saved}`);
    } catch (err) {
      router.refresh();
      showToast(err instanceof Error ? err.message : "Nepavyko įkelti dokumento", "error");
    } finally {
      setUploading(null);
      const input = fileInputRefs.current[category];
      if (input) input.value = "";
    }
  }

  function deleteForm(doc: ListingDocumentVersion, label: string) {
    return (
      <ToastForm action={deleteListingDocument} successMessage="Dokumentas perkeltas į šiukšlinę">
        <input type="hidden" name="path" value={doc.path} />
        <input type="hidden" name="listing_id" value={listingId} />
        <ConfirmSubmitButton
          confirmText={`Pašalinti dokumentą „${label}" (${doc.fileName})?`}
          className="text-xs text-red-600 hover:underline"
        >
          Šalinti
        </ConfirmSubmitButton>
      </ToastForm>
    );
  }

  function slot(cat: DocumentCategory) {
    const versions = documents[cat.value] ?? [];
    const [latest, ...older] = versions;
    const slotLinks = links[cat.value] ?? [];
    const isUploading = uploading === cat.value;

    return (
      <li key={cat.value} className="py-2.5">
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-sm font-medium text-navy-950">
              {cat.label}
              {versions.length > 1 && (
                <span className="ml-1.5 text-xs font-normal text-navy-950/40">
                  {versions.length} failai
                </span>
              )}
            </p>
            {latest && (
              <p className="truncate text-xs text-navy-950/40">
                {latest.fileName}
                {uploadedOn(latest.updatedAt) && ` · įkelta ${uploadedOn(latest.updatedAt)}`}
              </p>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {latest?.url && (
              <a
                href={latest.url}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-secondary btn-sm"
              >
                Peržiūrėti
              </a>
            )}

            {canEdit && (
              <>
                <input
                  ref={(el) => {
                    fileInputRefs.current[cat.value] = el;
                  }}
                  type="file"
                  multiple
                  className="hidden"
                  onChange={(e) => handleFileChange(cat.value, e.target.files)}
                />
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={() => fileInputRefs.current[cat.value]?.click()}
                  className="btn-secondary btn-sm disabled:cursor-not-allowed disabled:opacity-60"
                >
                  {isUploading ? "Keliama..." : latest ? "Pridėti" : "Įkelti"}
                </button>
                <button
                  type="button"
                  onClick={() => openLinkForm(cat.value)}
                  title="Pridėti Google Drive nuorodą"
                  className={`btn-secondary btn-sm ${linkFormFor === cat.value ? "bg-navy-100" : ""}`}
                >
                  🔗
                </button>

                {latest && deleteForm(latest, cat.label)}
              </>
            )}
          </div>
        </div>

        {slotLinks.length > 0 && (
          <ul className="mt-1.5 space-y-1">
            {slotLinks.map((link) => (
              <li key={link.id} className="flex items-center justify-between gap-2 text-xs">
                <a
                  href={link.url}
                  target="_blank"
                  rel="noopener noreferrer nofollow"
                  className="min-w-0 truncate text-navy-700 hover:underline"
                  title={link.url}
                >
                  🔗 {link.label || "Google Drive"}
                </a>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => removeLink(link, cat.label)}
                    className="shrink-0 text-red-600 hover:underline"
                  >
                    Šalinti
                  </button>
                )}
              </li>
            ))}
          </ul>
        )}

        {canEdit && linkFormFor === cat.value && (
          <div className="mt-2 space-y-2 rounded-lg border border-navy-900/10 bg-navy-50/60 p-2.5">
            <input
              type="url"
              autoFocus
              value={linkUrl}
              onChange={(e) => setLinkUrl(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter") {
                  e.preventDefault();
                  void saveLink(cat.value);
                }
                if (e.key === "Escape") setLinkFormFor(null);
              }}
              placeholder="https://drive.google.com/…"
              className="field-input"
            />
            <input
              type="text"
              value={linkLabel}
              onChange={(e) => setLinkLabel(e.target.value)}
              placeholder="Pavadinimas (nebūtina)"
              maxLength={200}
              className="field-input"
            />
            <p className="text-[11px] leading-snug text-amber-800">
              Nuorodą atidarys tik tie, kam Google Drive suteikta prieiga. Laikyk failą įmonės
              bendrajame diske (Shared drive), o bendrinimą palik „Ribota“ — ne „Bet kas, turintis
              nuorodą“.
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setLinkFormFor(null)} className="btn-secondary btn-sm">
                Atšaukti
              </button>
              <button
                type="button"
                onClick={() => saveLink(cat.value)}
                disabled={savingLink || !linkUrl.trim()}
                className="btn-primary btn-sm disabled:opacity-50"
              >
                {savingLink ? "Saugoma..." : "Išsaugoti nuorodą"}
              </button>
            </div>
          </div>
        )}

        {older.length > 0 && (
          <details className="mt-1.5">
            <summary className="cursor-pointer text-xs text-navy-950/50 hover:text-navy-950">
              Kiti failai ({older.length})
            </summary>
            <ul className="mt-1.5 space-y-1 pl-3">
              {older.map((doc) => (
                <li key={doc.path} className="flex items-center justify-between gap-2 text-xs">
                  <span className="min-w-0 truncate text-navy-950/60">
                    {doc.fileName}
                    {uploadedOn(doc.updatedAt) && ` · ${uploadedOn(doc.updatedAt)}`}
                  </span>
                  <span className="flex shrink-0 items-center gap-2">
                    {doc.url && (
                      <a
                        href={doc.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-navy-950/60 hover:underline"
                      >
                        Peržiūrėti
                      </a>
                    )}
                    {canEdit && deleteForm(doc, cat.label)}
                  </span>
                </li>
              ))}
            </ul>
          </details>
        )}
      </li>
    );
  }

  return (
    <div className="card p-5">
      <button
        type="button"
        onClick={() => collapsible && setOpen((v) => !v)}
        className={`flex w-full items-center justify-between gap-2 text-left ${
          collapsible ? "" : "cursor-default"
        }`}
      >
        <p className="text-sm font-semibold text-navy-950">
          {title}
          {filled > 0 && (
            <span className="ml-2 text-xs font-normal text-navy-950/45">
              užpildyta {filled} iš {categories.length}
            </span>
          )}
        </p>
        {collapsible && (
          <span className="shrink-0 text-xs whitespace-nowrap text-navy-950/40">
            {open ? "Slėpti ▾" : "Rodyti ▸"}
          </span>
        )}
      </button>

      {open && (
        <>
          {description && <p className="mt-1 text-xs text-navy-950/50">{description}</p>}

          <ul
            className={
              layout === "grid"
                ? "mt-2 grid grid-cols-1 gap-x-6 md:grid-cols-2 xl:grid-cols-3"
                : "mt-2 divide-y divide-navy-900/[0.06]"
            }
          >
            {layout === "grid"
              ? categories.map((cat) => (
                  <div key={cat.value} className="border-b border-navy-900/[0.06]">
                    <ul>{slot(cat)}</ul>
                  </div>
                ))
              : categories.map(slot)}
          </ul>
        </>
      )}
    </div>
  );
}
