"use client";

import { Select } from "@/app/dashboard/select";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { deletePartner, addPartnerReview } from "./actions";
import { showToast } from "../toast";
import { ToastForm } from "../toast-form";
import { DeleteWithCodeButton } from "../delete-with-code-button";
import { PartnerModal } from "./partner-modal";
import { ContactInitials } from "../tasks/task-fields";
import { ContactLine } from "../contact-links";
import { PARTNER_CATEGORIES } from "./partner-constants";

export type Partner = {
  id: string;
  name: string;
  category: string;
  phone: string | null;
  email: string | null;
  company: string | null;
  notes: string | null;
  created_by?: string | null;
  photoUrl?: string | null;
};

export type PartnerReview = {
  id: string;
  partner_id: string;
  rating: number;
  comment: string | null;
  created_at: string;
};

function buildMailtoHref(partner: Partner) {
  const subject = `Užklausa: ${partner.category}`;
  const body = `Sveiki, ${partner.name},\n\nNorėčiau pasiteirauti dėl ${partner.category.toLowerCase()} paslaugų.\n\nPagarbiai,`;
  return `mailto:${partner.email ?? ""}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

function StarRating({ value }: { value: number }) {
  return (
    <span className="text-amber-500">
      {"★".repeat(Math.round(value))}
      <span className="text-navy-950/20">{"★".repeat(5 - Math.round(value))}</span>
    </span>
  );
}

function ReviewForm({ partnerId }: { partnerId: string }) {
  const router = useRouter();
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.set("partner_id", partnerId);
      formData.set("rating", String(rating));
      formData.set("comment", comment);
      const result = await addPartnerReview(formData);
      if (result?.error) {
        showToast(result.error, "error");
        return;
      }
      setComment("");
      router.refresh();
      showToast("Įvertinimas pridėtas");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex items-center gap-2">
      <Select
        value={rating}
        onChange={(e) => setRating(Number(e.target.value))}
        className="field-input w-auto text-xs"
      >
        {[5, 4, 3, 2, 1].map((n) => (
          <option key={n} value={n}>
            {"★".repeat(n)}
          </option>
        ))}
      </Select>
      <input
        type="text"
        value={comment}
        onChange={(e) => setComment(e.target.value)}
        placeholder="Komentaras (nebūtina)"
        className="field-input flex-1 text-xs"
      />
      <button type="submit" disabled={submitting} className="btn-secondary btn-sm disabled:opacity-50">
        {submitting ? "..." : "Vertinti"}
      </button>
    </form>
  );
}

export function PartnersManager({
  partners,
  reviewsByPartner,
  currentUserId,
  orgId,
  isOwner,
}: {
  partners: Partner[];
  reviewsByPartner: Record<string, PartnerReview[]>;
  currentUserId: string;
  orgId: string;
  isOwner: boolean;
}) {
  const [categoryFilter, setCategoryFilter] = useState("");
  const [modal, setModal] = useState<{ partner: Partner | null } | null>(null);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const filtered = categoryFilter ? partners.filter((p) => p.category === categoryFilter) : partners;

  // Anyone in the agency adds partners; only whoever added one, or the
  // owner, edits or removes it.
  const canManage = (partner: Partner) => isOwner || partner.created_by === currentUserId;

  function averageRating(partnerId: string) {
    const reviews = reviewsByPartner[partnerId] ?? [];
    if (reviews.length === 0) return null;
    return reviews.reduce((sum, r) => sum + r.rating, 0) / reviews.length;
  }

  return (
    <div className="space-y-4">
      <div className="filter-bar justify-between">
        <Select
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="filter-control"
        >
          <option value="">Visos specializacijos</option>
          {PARTNER_CATEGORIES.map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </Select>

        <button type="button" onClick={() => setModal({ partner: null })} className="btn-primary">
          + Naujas partneris
        </button>
      </div>

      <div className="space-y-2">
        {filtered.map((partner) => {
          const avg = averageRating(partner.id);
          const reviews = reviewsByPartner[partner.id] ?? [];
          const isExpanded = expandedId === partner.id;

          return (
            <div key={partner.id} className="card p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex min-w-0 items-center gap-3">
                  <ContactInitials name={partner.name} photoUrl={partner.photoUrl} size={36} />
                  <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <p className="font-medium text-navy-950">{partner.name}</p>
                    {avg != null && (
                      <span className="text-xs">
                        <StarRating value={avg} /> <span className="text-navy-950/40">({reviews.length})</span>
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-navy-950/50">
                    {partner.category}
                    {partner.company && ` · ${partner.company}`}
                  </p>
                  <p className="text-xs text-navy-950/60">
                    <ContactLine phone={partner.phone} email={partner.email} />
                  </p>
                  </div>
                </div>

                <div className="flex shrink-0 items-center gap-2">
                  {partner.email && (
                    <a href={buildMailtoHref(partner)} className="btn-secondary btn-sm">
                      ✉️ Siųsti
                    </a>
                  )}
                  <button
                    type="button"
                    onClick={() => setExpandedId((cur) => (cur === partner.id ? null : partner.id))}
                    className="btn-secondary btn-sm"
                  >
                    Įvertinimai
                  </button>
                  {canManage(partner) && (
                    <>
                      <button
                        type="button"
                        onClick={() => setModal({ partner })}
                        className="btn-secondary btn-sm"
                      >
                        Redaguoti
                      </button>
                      <ToastForm action={deletePartner} successMessage="Partneris ištrintas">
                        <input type="hidden" name="id" value={partner.id} />
                        <DeleteWithCodeButton
                          confirmText="Bus negrįžtamai ištrintas šis partneris."
                          confirmValue={partner.name}
                          className="text-xs text-red-600 hover:underline"
                        >
                          Ištrinti
                        </DeleteWithCodeButton>
                      </ToastForm>
                    </>
                  )}
                </div>
              </div>

              {isExpanded && (
                <div className="mt-3 space-y-2 border-t border-navy-900/[0.06] pt-3">
                  {reviews.length === 0 ? (
                    <p className="text-xs text-navy-950/40">Įvertinimų dar nėra.</p>
                  ) : (
                    reviews.map((r) => (
                      <div key={r.id} className="text-sm">
                        <StarRating value={r.rating} />
                        {r.comment && <span className="ml-2 text-navy-950/70">{r.comment}</span>}
                      </div>
                    ))
                  )}
                  <ReviewForm partnerId={partner.id} />
                </div>
              )}

              {partner.notes && (
                <p className="mt-2 text-xs text-navy-950/50">{partner.notes}</p>
              )}
            </div>
          );
        })}

        {filtered.length === 0 && (
          <div className="card p-8 text-center text-sm text-navy-950/50">Partnerių nerasta.</div>
        )}
      </div>

      {modal && <PartnerModal partner={modal.partner} orgId={orgId} onClose={() => setModal(null)} />}
    </div>
  );
}
