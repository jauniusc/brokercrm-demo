"use client";

import { useState } from "react";
import Link from "next/link";
import { CommentsSection } from "../comments/comments-section";

export type DocumentRow = {
  id: string;
  fileName: string;
  label: string | null;
  url: string | null;
  updatedAt: string | null;
  sourceLabel: string;
  sourceHref: string;
  commentEntityId: string;
};

export function DocumentsHubManager({
  documents,
  currentUserId,
}: {
  documents: DocumentRow[];
  currentUserId: string;
}) {
  const [search, setSearch] = useState("");
  const [openCommentsId, setOpenCommentsId] = useState<string | null>(null);

  const filtered = documents.filter((d) => {
    if (!search.trim()) return true;
    const q = search.toLowerCase();
    return (
      d.fileName.toLowerCase().includes(q) ||
      (d.label?.toLowerCase().includes(q) ?? false) ||
      d.sourceLabel.toLowerCase().includes(q)
    );
  });

  return (
    <div className="space-y-4">
      <input
        type="text"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Ieškoti pagal failo pavadinimą ar susijusį objektą"
        className="filter-search w-full"
      />

      <div className="card divide-y divide-navy-900/[0.06] p-0">
        {filtered.map((doc) => (
          <div key={doc.id} className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate text-sm font-medium text-navy-950">
                  {doc.label ?? doc.fileName}
                </p>
                <Link
                  href={doc.sourceHref}
                  className="text-xs text-navy-950/50 hover:text-navy-950 hover:underline"
                >
                  {doc.sourceLabel}
                </Link>
              </div>

              <div className="flex shrink-0 items-center gap-2">
                {doc.url && (
                  <a href={doc.url} target="_blank" rel="noopener noreferrer" className="btn-secondary btn-sm">
                    Peržiūrėti
                  </a>
                )}
                <button
                  type="button"
                  onClick={() =>
                    setOpenCommentsId((cur) => (cur === doc.id ? null : doc.id))
                  }
                  className="btn-secondary btn-sm"
                >
                  💬
                </button>
              </div>
            </div>

            {openCommentsId === doc.id && (
              <div className="mt-3 border-t border-navy-900/[0.06] pt-3">
                <CommentsSection
                  entityType="document"
                  entityId={doc.commentEntityId}
                  currentUserId={currentUserId}
                />
              </div>
            )}
          </div>
        ))}

        {filtered.length === 0 && (
          <div className="p-8 text-center text-sm text-navy-950/50">
            Dokumentų nerasta.
          </div>
        )}
      </div>
    </div>
  );
}
