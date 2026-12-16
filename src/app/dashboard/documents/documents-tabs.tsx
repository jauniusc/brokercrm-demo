"use client";

import { useState } from "react";
import { DocumentsHubManager, type DocumentRow } from "./documents-hub-manager";
import { TemplatesLibrary, type RequestTemplate } from "./templates-library";
import { MunicipalityContactsManager, type MunicipalityContact } from "./municipality-contacts-manager";

type Tab = "dokumentai" | "sablonai" | "savivaldybes";

export function DocumentsTabs({
  documents,
  templates,
  contacts,
  currentUserId,
  isOwner,
  initialTab,
}: {
  documents: DocumentRow[];
  templates: RequestTemplate[];
  contacts: MunicipalityContact[];
  currentUserId: string;
  isOwner: boolean;
  initialTab: Tab;
}) {
  const [tab, setTab] = useState<Tab>(initialTab);

  const TABS: { key: Tab; label: string }[] = [
    { key: "dokumentai", label: "Dokumentai" },
    { key: "sablonai", label: "Šablonai" },
    { key: "savivaldybes", label: "Savivaldybės" },
  ];

  return (
    <div className="space-y-4">
      <div className="tab-group">
        {TABS.map((t) => (
          <button
            key={t.key}
            type="button"
            onClick={() => setTab(t.key)}
            className={`tab ${tab === t.key ? "tab-active" : ""}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "dokumentai" && (
        <DocumentsHubManager documents={documents} currentUserId={currentUserId} />
      )}
      {tab === "sablonai" && (
        <TemplatesLibrary templates={templates} currentUserId={currentUserId} isOwner={isOwner} />
      )}
      {tab === "savivaldybes" && (
        <MunicipalityContactsManager
          contacts={contacts}
          templates={templates}
          currentUserId={currentUserId}
          isOwner={isOwner}
        />
      )}
    </div>
  );
}
