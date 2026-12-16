"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { showToast } from "../toast";
import { DeleteWithCodeButton } from "../delete-with-code-button";
import {
  archiveBuyerRequirement,
  deleteBuyerRequirement,
  updateRequirementComment,
} from "./actions";
import { BuyerRequirementModal } from "./buyer-requirement-modal";
import { RequirementFoundModal } from "./requirement-found-modal";
import {
  DealTypeBadge,
  UrgencyBadge,
  formatRange,
  type BuyerRequirement,
} from "./buyer-requirements-manager";
import {
  PROPERTY_CATEGORY_BY_VALUE,
  REQUIREMENT_STATUS_CLASSES,
  REQUIREMENT_STATUS_LABELS,
} from "./requirement-constants";
import type { MatchListing } from "./matching";

function Fact({ label, value }: { label: string; value: React.ReactNode }) {
  if (value == null || value === "") return null;
  return (
    <div>
      <p className="text-[11px] font-medium tracking-wide text-navy-950/45 uppercase">{label}</p>
      <p className="mt-0.5 text-sm text-navy-950">{value}</p>
    </div>
  );
}

/**
 * One requirement on its own page — the same place the broker lands on
 * from the list, from a contact, or from an object that matched it.
 */
export function RequirementView({
  requirement,
  clientLabel,
  clients,
  matches,
  matchedListing,
}: {
  requirement: BuyerRequirement;
  clientLabel: string | null;
  clients: { id: string; label: string }[];
  matches: MatchListing[];
  matchedListing: MatchListing | null;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [found, setFound] = useState(false);
  const [comment, setComment] = useState(requirement.comment ?? "");
  const [savedComment, setSavedComment] = useState(requirement.comment ?? "");
  const [savingComment, setSavingComment] = useState(false);

  const category = requirement.property_main
    ? PROPERTY_CATEGORY_BY_VALUE[requirement.property_main]
    : null;

  const place = [requirement.country, requirement.city, requirement.district, requirement.street]
    .filter(Boolean)
    .join(", ");

  const period =
    requirement.period_from || requirement.period_to
      ? `${requirement.period_from ?? "…"} – ${requirement.period_to ?? "…"}`
      : null;

  function setStatus(status: string, message: string) {
    const formData = new FormData();
    formData.set("id", requirement.id);
    formData.set("status", status);
    archiveBuyerRequirement(formData).then((result) => {
      if (result?.error) return showToast(result.error, "error");
      router.refresh();
      showToast(message);
    });
  }

  async function saveComment() {
    if (savingComment) return;
    setSavingComment(true);
    try {
      const result = await updateRequirementComment(requirement.id, comment);
      if (result?.error) {
        showToast(result.error, "error");
        return;
      }
      setSavedComment(comment.trim());
      showToast("Komentaras išsaugotas");
      router.refresh();
    } finally {
      setSavingComment(false);
    }
  }

  async function handleDelete() {
    const formData = new FormData();
    formData.set("id", requirement.id);
    const result = await deleteBuyerRequirement(formData);
    if (result?.error) return showToast(result.error, "error");
    showToast("Poreikis ištrintas");
    router.push("/dashboard/buyer-requirements");
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <Link
          href="/dashboard/buyer-requirements"
          className="text-sm font-medium text-navy-950/60 hover:text-navy-950"
        >
          ← Atgal į poreikius
        </Link>

        <div className="flex flex-wrap items-center gap-2">
          <button type="button" onClick={() => setEditing(true)} className="btn-secondary">
            Redaguoti
          </button>
          {requirement.status === "active" && (
            <button type="button" onClick={() => setFound(true)} className="btn-primary">
              Rasta
            </button>
          )}
          <button
            type="button"
            onClick={() =>
              setStatus(
                requirement.status === "archived" ? "active" : "archived",
                requirement.status === "archived" ? "Grąžinta į aktyvius" : "Perkelta į archyvą",
              )
            }
            className="btn-secondary"
          >
            {requirement.status === "archived" ? "Atkurti" : "Į archyvą"}
          </button>
          <form action={handleDelete}>
            <DeleteWithCodeButton
              confirmText="Bus negrįžtamai ištrintas šis kliento poreikis."
              confirmValue={requirement.title}
              className="btn-danger"
            >
              Ištrinti
            </DeleteWithCodeButton>
          </form>
        </div>
      </div>

      <div className="card space-y-4 p-5">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <DealTypeBadge dealType={requirement.deal_type} />
            <UrgencyBadge urgency={requirement.urgency} />
            <span className={`badge ${REQUIREMENT_STATUS_CLASSES[requirement.status] ?? ""}`}>
              {REQUIREMENT_STATUS_LABELS[requirement.status] ?? requirement.status}
            </span>
          </div>
          <h1 className="mt-2 text-xl font-extrabold tracking-tight text-navy-950">
            {requirement.title}
          </h1>
        </div>

        {category && (
          <div>
            <p className="text-[11px] font-medium tracking-wide text-navy-950/45 uppercase">
              Ko ieško
            </p>
            <p className="mt-1 text-sm font-semibold text-navy-950">
              {category.icon} {category.label}
            </p>
            {(requirement.property_subtypes ?? []).length > 0 && (
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {(requirement.property_subtypes ?? []).map((sub) => (
                  <span
                    key={sub}
                    className="rounded-lg bg-navy-50 px-2 py-1 text-xs font-medium text-navy-950/70"
                  >
                    {sub}
                  </span>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="grid grid-cols-2 gap-x-4 gap-y-3 border-t border-navy-900/[0.06] pt-4 sm:grid-cols-3">
          <Fact
            label="Kontaktas"
            value={
              requirement.client_id && clientLabel ? (
                <Link
                  href={`/dashboard/clients/${requirement.client_id}`}
                  className="text-navy-700 hover:underline"
                >
                  {clientLabel}
                </Link>
              ) : (
                "—"
              )
            }
          />
          <Fact label="Vieta" value={place || (requirement.locations ?? "—")} />
          <Fact label="Kiti rajonai" value={requirement.locations} />
          <Fact label="Kaina" value={formatRange(requirement.price_min, requirement.price_max, "€") ?? "—"} />
          <Fact label="Plotas" value={formatRange(requirement.area_min, requirement.area_max, "m²") ?? "—"} />
          <Fact label="Laikotarpis" value={period} />
          <Fact label="Kambarių sk." value={requirement.rooms} />
          <Fact label="Šildymas" value={requirement.heating} />
          <Fact label="Įrengimas" value={requirement.finishing} />
          <Fact label="Pastato tipas" value={requirement.building_type} />
          <Fact
            label="Matomumas"
            value={requirement.is_shared ? "Visa organizacija" : "Tik aš"}
          />
        </div>

        {requirement.status === "found" && (
          <div className="rounded-xl bg-emerald-50 px-4 py-3 text-sm text-emerald-900">
            <p className="font-semibold">Rasta</p>
            <p className="mt-1">
              {matchedListing ? (
                <Link href={`/dashboard/listings/${matchedListing.id}`} className="hover:underline">
                  {matchedListing.title}
                </Link>
              ) : (
                "Objektas nenurodytas"
              )}
              {requirement.commission_amount != null && (
                <>
                  {" · komisinis "}
                  {new Intl.NumberFormat("lt-LT").format(requirement.commission_amount)} €
                </>
              )}
              {requirement.closed_at && ` · ${requirement.closed_at.slice(0, 10)}`}
            </p>
          </div>
        )}
      </div>

      <div className="card p-5">
        <p className="mb-2 text-sm font-semibold text-navy-950">Komentaras</p>
        <textarea
          value={comment}
          rows={3}
          onChange={(e) => setComment(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) {
              e.preventDefault();
              void saveComment();
            }
          }}
          placeholder="Ką svarbu žinoti apie šį poreikį?"
          className="field-input"
        />
        <div className="mt-2 flex items-center justify-end gap-2">
          <span className="mr-auto text-[11px] text-navy-950/40">Ctrl+Enter — išsaugoti</span>
          <button
            type="button"
            onClick={saveComment}
            disabled={savingComment || comment.trim() === savedComment.trim()}
            className="btn-primary btn-sm disabled:opacity-50"
          >
            {savingComment ? "Saugoma..." : "Išsaugoti"}
          </button>
        </div>
      </div>

      <div className="card p-5">
        <p className="mb-2 text-sm font-semibold text-navy-950">
          Atitinkantys objektai ({matches.length})
        </p>
        {matches.length === 0 ? (
          <p className="text-sm text-navy-950/40">Kol kas nieko tinkamo nėra.</p>
        ) : (
          <div className="space-y-1">
            {matches.map((m) => (
              <Link
                key={m.id}
                href={`/dashboard/listings/${m.id}`}
                className="flex items-center justify-between gap-3 rounded-lg px-2 py-1.5 text-sm hover:bg-navy-50"
              >
                <span className="min-w-0 truncate text-navy-950">{m.title}</span>
                <span className="shrink-0 text-xs text-navy-950/50">
                  {m.price != null ? `${new Intl.NumberFormat("lt-LT").format(m.price)} €` : "—"}
                </span>
              </Link>
            ))}
          </div>
        )}
      </div>

      {editing && (
        <BuyerRequirementModal
          requirement={requirement}
          clients={clients}
          onClose={() => setEditing(false)}
        />
      )}

      {found && (
        <RequirementFoundModal
          requirementId={requirement.id}
          title={requirement.title}
          matches={matches}
          onClose={() => setFound(false)}
        />
      )}
    </div>
  );
}
