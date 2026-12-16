"use client";

import { useState } from "react";
import { showToast } from "../toast";
import { draftListingFlyer, type ListingFlyer } from "./flyer-actions";

/**
 * The object as a one-page flyer to show or print for a client. The AI
 * writes it from the object's own record; the broker can edit every line
 * before printing, because a flyer goes out with their name on it.
 */
export function FlyerPanel({
  listingId,
  listingTitle,
  price,
  location,
  coverUrl,
  brokerName,
  brokerPhone,
  brokerEmail,
}: {
  listingId: string;
  listingTitle: string;
  price: number | null;
  location: string | null;
  coverUrl: string | null;
  brokerName: string | null;
  brokerPhone: string | null;
  brokerEmail: string | null;
}) {
  const [busy, setBusy] = useState(false);
  const [flyer, setFlyer] = useState<ListingFlyer | null>(null);

  async function generate() {
    if (busy) return;
    setBusy(true);
    try {
      const result = await draftListingFlyer(listingId);
      if ("error" in result) {
        showToast(result.error, "error");
        return;
      }
      setFlyer(result.flyer);
    } finally {
      setBusy(false);
    }
  }

  function edit<K extends keyof ListingFlyer>(key: K, value: ListingFlyer[K]) {
    setFlyer((prev) => (prev ? { ...prev, [key]: value } : prev));
  }

  function copyText() {
    if (!flyer) return;
    const text = [
      flyer.headline,
      flyer.subheadline,
      "",
      flyer.intro,
      "",
      ...flyer.highlights.map((h) => `• ${h}`),
      "",
      flyer.description,
      "",
      flyer.closing,
    ]
      .filter((line) => line !== undefined)
      .join("\n");
    navigator.clipboard.writeText(text).then(
      () => showToast("Tekstas nukopijuotas"),
      () => showToast("Nepavyko nukopijuoti", "error"),
    );
  }

  // Printing happens in a window of its own: the dashboard's own layout,
  // sidebar and colours have no business on a client's handout.
  function print() {
    if (!flyer) return;
    const escape = (value: string) =>
      value.replace(/[&<>]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;" })[c] ?? c);

    const html = `<!doctype html>
<html lang="lt"><head><meta charset="utf-8" />
<title>${escape(flyer.headline || listingTitle)}</title>
<style>
  @page { size: A4; margin: 16mm; }
  body { font-family: system-ui, -apple-system, "Segoe UI", sans-serif; color: #0f172a; margin: 0; }
  h1 { font-size: 26px; margin: 0 0 4px; letter-spacing: -0.02em; }
  h2 { font-size: 14px; font-weight: 500; color: #475569; margin: 0 0 18px; }
  img { width: 100%; height: 320px; object-fit: cover; border-radius: 12px; margin-bottom: 18px; }
  .price { font-size: 22px; font-weight: 800; margin: 0 0 14px; }
  ul { padding-left: 18px; margin: 0 0 16px; }
  li { margin-bottom: 4px; font-size: 13px; }
  p { font-size: 13px; line-height: 1.55; margin: 0 0 12px; }
  .broker { margin-top: 24px; border-top: 1px solid #e2e8f0; padding-top: 12px; font-size: 13px; color: #334155; }
</style></head>
<body>
  ${coverUrl ? `<img src="${escape(coverUrl)}" alt="" />` : ""}
  <h1>${escape(flyer.headline || listingTitle)}</h1>
  <h2>${escape(flyer.subheadline || location || "")}</h2>
  ${price != null ? `<p class="price">${new Intl.NumberFormat("lt-LT").format(price)} €</p>` : ""}
  ${flyer.intro ? `<p>${escape(flyer.intro)}</p>` : ""}
  ${flyer.highlights.length ? `<ul>${flyer.highlights.map((h) => `<li>${escape(h)}</li>`).join("")}</ul>` : ""}
  ${flyer.description ? `<p>${escape(flyer.description)}</p>` : ""}
  ${flyer.closing ? `<p><strong>${escape(flyer.closing)}</strong></p>` : ""}
  <div class="broker">
    ${escape(brokerName ?? "")}<br />
    ${escape([brokerPhone, brokerEmail].filter(Boolean).join(" · "))}
  </div>
</body></html>`;

    const win = window.open("", "_blank", "width=820,height=1000");
    if (!win) {
      showToast("Naršyklė užblokavo langą — leiskite iššokančius langus.", "error");
      return;
    }
    win.document.write(html);
    win.document.close();
    win.focus();
    // The cover has to load before the print dialog measures the page.
    setTimeout(() => win.print(), 400);
  }

  return (
    <div className="card p-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm font-semibold text-navy-950">Skrajutė klientui</p>
          <p className="mt-0.5 text-xs text-navy-950/50">
            AI parašo tekstą iš šio objekto duomenų. Prieš spausdinant gali viską pataisyti.
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={generate} disabled={busy} className="btn-secondary disabled:opacity-60">
            {busy ? "Rašo…" : flyer ? "Perrašyti su AI" : "Paruošti su AI"}
          </button>
          {flyer && (
            <>
              <button type="button" onClick={copyText} className="btn-secondary">
                Kopijuoti tekstą
              </button>
              <button type="button" onClick={print} className="btn-primary">
                Spausdinti / PDF
              </button>
            </>
          )}
        </div>
      </div>

      {flyer && (
        <div className="mt-4 space-y-3 border-t border-navy-900/[0.06] pt-4">
          <div>
            <label className="field-label">Antraštė</label>
            <input
              type="text"
              value={flyer.headline}
              onChange={(e) => edit("headline", e.target.value)}
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label">Paantraštė</label>
            <input
              type="text"
              value={flyer.subheadline}
              onChange={(e) => edit("subheadline", e.target.value)}
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label">Įžanga</label>
            <textarea
              rows={2}
              value={flyer.intro}
              onChange={(e) => edit("intro", e.target.value)}
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label">Privalumai (po vieną eilutėje)</label>
            <textarea
              rows={Math.max(3, flyer.highlights.length)}
              value={flyer.highlights.join("\n")}
              onChange={(e) =>
                edit(
                  "highlights",
                  e.target.value.split("\n").map((line) => line.trim()).filter(Boolean),
                )
              }
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label">Aprašymas</label>
            <textarea
              rows={5}
              value={flyer.description}
              onChange={(e) => edit("description", e.target.value)}
              className="field-input"
            />
          </div>
          <div>
            <label className="field-label">Kvietimas</label>
            <input
              type="text"
              value={flyer.closing}
              onChange={(e) => edit("closing", e.target.value)}
              className="field-input"
            />
          </div>
        </div>
      )}
    </div>
  );
}
