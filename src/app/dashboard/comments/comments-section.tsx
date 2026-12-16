"use client";

import { useEffect, useState } from "react";
import {
  createComment,
  deleteComment,
  getComments,
  type Comment,
  type CommentAuthor,
  type EntityType,
} from "./actions";
import { MemberChip } from "../avatar";
import { showToast } from "../toast";

function formatDateTime(iso: string) {
  return new Date(iso).toLocaleString("lt-LT", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

// Drop-in comment thread for any entity — pass the type and id, and (for
// pages that need the new comment to show up without a manual refresh) the
// path to revalidate. Loads on demand rather than being fetched by the
// parent server component, so a page with many documents/rows doesn't pay
// for every thread up front.
export function CommentsSection({
  entityType,
  entityId,
  currentUserId,
  revalidatePath,
}: {
  entityType: EntityType;
  entityId: string;
  currentUserId: string;
  revalidatePath?: string;
}) {
  const [comments, setComments] = useState<Comment[] | null>(null);
  const [authors, setAuthors] = useState<Record<string, CommentAuthor>>({});
  const [body, setBody] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function load() {
    const result = await getComments(entityType, entityId);
    setComments(result.comments);
    setAuthors(result.authors);
  }

  useEffect(() => {
    let cancelled = false;
    getComments(entityType, entityId).then((result) => {
      if (cancelled) return;
      setComments(result.comments);
      setAuthors(result.authors);
    });
    return () => {
      cancelled = true;
    };
  }, [entityType, entityId]);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = body.trim();
    if (!trimmed || submitting) return;

    setSubmitting(true);
    try {
      const formData = new FormData();
      formData.set("entity_type", entityType);
      formData.set("entity_id", entityId);
      formData.set("body", trimmed);
      if (revalidatePath) formData.set("revalidate_path", revalidatePath);
      const result = await createComment(formData);
      if (result?.error) {
        showToast(result.error, "error");
        return;
      }
      setBody("");
      await load();
      showToast("Komentaras pridėtas");
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete(commentId: string) {
    const formData = new FormData();
    formData.set("comment_id", commentId);
    if (revalidatePath) formData.set("revalidate_path", revalidatePath);
    const result = await deleteComment(formData);
    if (result?.error) {
      showToast(result.error, "error");
      return;
    }
    await load();
  }

  return (
    <div className="space-y-3">
      {comments === null ? (
        <p className="text-xs text-navy-950/40">Kraunama...</p>
      ) : comments.length === 0 ? (
        <p className="text-xs text-navy-950/40">Komentarų dar nėra.</p>
      ) : (
        <div className="space-y-3">
          {comments.map((c) => {
            const author = authors[c.created_by];
            return (
              <div key={c.id} className="flex items-start justify-between gap-2 text-sm">
                <div className="min-w-0 flex-1">
                  {author && (
                    <div className="mb-0.5 flex items-center gap-1.5 text-xs text-navy-950/50">
                      <MemberChip
                        id={c.created_by}
                        email={author.email}
                        fullName={author.full_name}
                        avatarUrl={author.avatar_url}
                        size={16}
                      />
                      <span>· {formatDateTime(c.created_at)}</span>
                    </div>
                  )}
                  <p className="whitespace-pre-wrap text-navy-950/80">{c.body}</p>
                </div>
                {c.created_by === currentUserId && (
                  <button
                    type="button"
                    onClick={() => handleDelete(c.id)}
                    className="shrink-0 text-xs text-navy-950/30 hover:text-red-600"
                  >
                    Ištrinti
                  </button>
                )}
              </div>
            );
          })}
        </div>
      )}

      <form onSubmit={handleSubmit} className="flex items-end gap-2">
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          placeholder="Rašyti komentarą..."
          rows={2}
          className="field-input flex-1 text-sm"
        />
        <button
          type="submit"
          disabled={submitting || !body.trim()}
          className="btn-secondary btn-sm disabled:opacity-50"
        >
          {submitting ? "..." : "Siųsti"}
        </button>
      </form>
    </div>
  );
}
