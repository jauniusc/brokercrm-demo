"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  createRequestTemplate,
  updateRequestTemplate,
  deleteRequestTemplate,
} from "../municipalities/actions";
import { showToast } from "../toast";
import { ToastForm } from "../toast-form";
import { DeleteWithCodeButton } from "../delete-with-code-button";
import { DOCUMENT_TEMPLATE_CATEGORIES, DOCUMENT_TEMPLATE_CATEGORY_LABELS } from "./document-template-constants";

export type RequestTemplate = {
  id: string;
  title: string;
  body: string;
  category: string | null;
  created_by?: string | null;
};

function TemplateForm({
  category,
  template,
  onDone,
}: {
  category: string | null;
  template?: RequestTemplate | null;
  onDone: () => void;
}) {
  const router = useRouter();
  const isEdit = !!template;
  const submittingRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const suggestions = DOCUMENT_TEMPLATE_CATEGORIES.find((c) => c.value === category)?.names ?? [];

  async function handleSubmit(formData: FormData) {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      const result = isEdit
        ? await updateRequestTemplate(formData)
        : await createRequestTemplate(formData);

      // Refused (e.g. not the author): keep the form open with what was typed.
      if (result?.error) {
        showToast(result.error, "error");
        return;
      }

      showToast(isEdit ? "Šablonas atnaujintas" : "Šablonas pridėtas");
      onDone();
      router.refresh();
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  return (
    <form action={handleSubmit} className="mb-4 space-y-2 rounded-lg border border-navy-900/10 p-3">
      {isEdit && <input type="hidden" name="id" value={template.id} />}
      <input type="hidden" name="category" value={template?.category ?? category ?? ""} />
      <input
        type="text"
        name="title"
        required
        list="document-template-name-suggestions"
        placeholder="Pavadinimas"
        defaultValue={template?.title ?? ""}
        className="field-input"
      />
      <datalist id="document-template-name-suggestions">
        {suggestions.map((name) => (
          <option key={name} value={name} />
        ))}
      </datalist>
      <textarea
        name="body"
        required
        rows={4}
        placeholder="Prašymo / dokumento tekstas"
        defaultValue={template?.body ?? ""}
        className="field-input"
      />
      <div className="flex gap-2">
        <button type="submit" disabled={isSubmitting} className="btn-primary btn-sm disabled:opacity-50">
          {isSubmitting ? "..." : "Išsaugoti"}
        </button>
        <button type="button" onClick={onDone} className="btn-secondary btn-sm">
          Atšaukti
        </button>
      </div>
    </form>
  );
}

export function TemplatesLibrary({
  templates,
  currentUserId,
  isOwner,
}: {
  templates: RequestTemplate[];
  currentUserId: string;
  isOwner: boolean;
}) {
  const [activeCategory, setActiveCategory] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editingTemplate, setEditingTemplate] = useState<RequestTemplate | null>(null);

  // Anyone adds templates; only the author or the owner edits or removes one.
  const canManage = (t: RequestTemplate) => isOwner || t.created_by === currentUserId;

  const countByCategory: Record<string, number> = {};
  for (const t of templates) {
    const key = t.category ?? "_none";
    countByCategory[key] = (countByCategory[key] ?? 0) + 1;
  }
  const uncategorizedCount = countByCategory._none ?? 0;

  const visibleTemplates =
    activeCategory === null
      ? templates
      : templates.filter((t) => (t.category ?? "_none") === activeCategory);

  return (
    <div className="flex flex-col gap-4 sm:flex-row">
      <aside className="card h-fit w-full shrink-0 space-y-0.5 p-2 sm:w-56">
        <button
          type="button"
          onClick={() => setActiveCategory(null)}
          className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm ${
            activeCategory === null ? "bg-navy-900 font-medium text-white" : "text-navy-950/70 hover:bg-navy-50"
          }`}
        >
          Visi tipai
          <span className={activeCategory === null ? "text-white/70" : "text-navy-950/40"}>
            {templates.length}
          </span>
        </button>

        {DOCUMENT_TEMPLATE_CATEGORIES.map((c) => (
          <button
            key={c.value}
            type="button"
            onClick={() => setActiveCategory(c.value)}
            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm ${
              activeCategory === c.value ? "bg-navy-900 font-medium text-white" : "text-navy-950/70 hover:bg-navy-50"
            }`}
          >
            {c.label}
            <span className={activeCategory === c.value ? "text-white/70" : "text-navy-950/40"}>
              {countByCategory[c.value] ?? 0}
            </span>
          </button>
        ))}

        {uncategorizedCount > 0 && (
          <button
            type="button"
            onClick={() => setActiveCategory("_none")}
            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-sm ${
              activeCategory === "_none" ? "bg-navy-900 font-medium text-white" : "text-navy-950/70 hover:bg-navy-50"
            }`}
          >
            Nekategorizuota
            <span className={activeCategory === "_none" ? "text-white/70" : "text-navy-950/40"}>
              {uncategorizedCount}
            </span>
          </button>
        )}
      </aside>

      <div className="card min-w-0 flex-1 p-5">
        <div className="mb-3 flex items-center justify-between gap-2">
          <div>
            <p className="text-sm font-semibold text-navy-950">
              {activeCategory === null
                ? "Visi šablonai"
                : activeCategory === "_none"
                  ? "Nekategorizuota"
                  : DOCUMENT_TEMPLATE_CATEGORY_LABELS[activeCategory]}
            </p>
            <p className="text-xs text-navy-950/50">
              Pakartotinai naudojami prašymų / dokumentų tekstai.
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setEditingTemplate(null);
              setShowForm((v) => !v);
            }}
            className="btn-secondary btn-sm"
          >
            {showForm ? "Atšaukti" : "+ Naujas šablonas"}
          </button>
        </div>

        {showForm && !editingTemplate && (
          <TemplateForm
            category={activeCategory === "_none" ? null : activeCategory}
            onDone={() => setShowForm(false)}
          />
        )}
        {editingTemplate && (
          <TemplateForm
            category={editingTemplate.category}
            template={editingTemplate}
            onDone={() => setEditingTemplate(null)}
          />
        )}

        <div className="space-y-2">
          {visibleTemplates.map((t) => (
            <div key={t.id} className="flex items-start justify-between gap-2 rounded-lg border border-navy-900/10 p-3">
              <div className="min-w-0">
                <p className="text-sm font-medium text-navy-950">{t.title}</p>
                {activeCategory === null && t.category && (
                  <p className="text-[11px] text-navy-950/40">
                    {DOCUMENT_TEMPLATE_CATEGORY_LABELS[t.category] ?? t.category}
                  </p>
                )}
                <p className="line-clamp-2 text-xs text-navy-950/50">{t.body}</p>
              </div>
              {canManage(t) && (
                <div className="flex shrink-0 items-center gap-3">
                  <button
                    type="button"
                    onClick={() => {
                      setShowForm(false);
                      setEditingTemplate(t);
                    }}
                    className="text-xs text-navy-950/60 hover:underline"
                  >
                    Redaguoti
                  </button>
                  <ToastForm action={deleteRequestTemplate} successMessage="Šablonas ištrintas">
                    <input type="hidden" name="id" value={t.id} />
                    <DeleteWithCodeButton
                      confirmText="Bus negrįžtamai ištrintas šis šablonas."
                      confirmValue={t.title}
                      className="text-xs text-red-600 hover:underline"
                    >
                      Ištrinti
                    </DeleteWithCodeButton>
                  </ToastForm>
                </div>
              )}
            </div>
          ))}
          {visibleTemplates.length === 0 && (
            <p className="text-xs text-navy-950/40">Šablonų šioje kategorijoje dar nėra.</p>
          )}
        </div>
      </div>
    </div>
  );
}
