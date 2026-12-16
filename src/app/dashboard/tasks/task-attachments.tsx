"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { deleteTaskAttachment } from "./actions";
import { uploadTaskAttachment, displayAttachmentName } from "./upload-task-attachment-client";
import type { TaskAttachment } from "./get-task-attachments";
import { showToast } from "../toast";

export function TaskAttachments({
  orgId,
  taskId,
  attachments,
}: {
  orgId: string;
  taskId: string;
  attachments: TaskAttachment[];
}) {
  const router = useRouter();
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  async function handleFiles(files: FileList | null) {
    if (!files || files.length === 0) return;
    setUploading(true);
    try {
      for (const file of Array.from(files)) {
        await uploadTaskAttachment(orgId, taskId, file);
      }
      router.refresh();
      showToast(files.length > 1 ? "Failai įkelti" : "Failas įkeltas");
    } catch (err) {
      showToast(err instanceof Error ? err.message : "Nepavyko įkelti failo", "error");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  }

  return (
    <div>
      <label className="field-label">Failai</label>

      {attachments.length > 0 && (
        <ul className="mb-2 space-y-1.5">
          {attachments.map((att) => (
            <li
              key={att.path}
              className="flex items-center justify-between gap-2 rounded-lg border border-navy-900/[0.06] px-2.5 py-1.5 text-xs"
            >
              {att.url ? (
                <a
                  href={att.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="truncate font-medium text-navy-950 hover:underline"
                >
                  {displayAttachmentName(att.fileName)}
                </a>
              ) : (
                <span className="truncate text-navy-950/60">
                  {displayAttachmentName(att.fileName)}
                </span>
              )}

              <button
                type="button"
                onClick={async () => {
                  const formData = new FormData();
                  formData.set("path", att.path);
                  const result = await deleteTaskAttachment(formData);
                  if (result?.error) return showToast(result.error, "error");
                  router.refresh();
                  showToast("Failas pašalintas");
                }}
                className="shrink-0 text-red-600 hover:underline"
              >
                Šalinti
              </button>
            </li>
          ))}
        </ul>
      )}

      <input
        ref={fileInputRef}
        type="file"
        multiple
        className="hidden"
        onChange={(e) => handleFiles(e.target.files)}
      />
      <button
        type="button"
        disabled={uploading}
        onClick={() => fileInputRef.current?.click()}
        className="btn-secondary btn-sm disabled:cursor-not-allowed disabled:opacity-60"
      >
        {uploading ? "Keliama..." : "+ Pridėti failą"}
      </button>
    </div>
  );
}
