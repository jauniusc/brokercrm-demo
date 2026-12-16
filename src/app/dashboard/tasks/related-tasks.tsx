"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { showToast } from "../toast";
import { deleteTask, updateTaskStatus } from "./actions";
import {
  STATUS_LABELS,
  PRIORITY_LABELS,
  STATUS_BADGE_CLASSES,
  PRIORITY_BADGE_CLASSES,
} from "./task-constants";

export type RelatedTask = {
  id: string;
  title: string;
  status: string;
  priority: string;
  end_time: string | null;
  start_time?: string | null;
  description?: string | null;
  location?: string | null;
};

function dayLabel(value: string | null | undefined) {
  return value ? new Date(value).toLocaleString("lt-LT", { dateStyle: "short", timeStyle: "short" }) : null;
}

/**
 * The tasks hanging off a contact or an object. Each row opens the task,
 * and the two things a broker does most often — tick it off, throw it away —
 * happen right here, with a quick look at the details in between.
 */
export function RelatedTasksCard({
  tasks,
  title = "Susijusios užduotys",
  emptyText = "Susijusių užduočių nėra.",
}: {
  tasks: RelatedTask[];
  title?: string;
  emptyText?: string;
}) {
  const router = useRouter();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [previewId, setPreviewId] = useState<string | null>(null);
  const [confirmId, setConfirmId] = useState<string | null>(null);

  async function toggleDone(task: RelatedTask) {
    if (busyId) return;
    setBusyId(task.id);
    try {
      const next = task.status === "done" ? "todo" : "done";
      const result = await updateTaskStatus(task.id, next);
      if (result?.error) {
        showToast(result.error, "error");
        return;
      }
      showToast(next === "done" ? "Pažymėta atlikta" : "Grąžinta į neatliktas");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  async function remove(task: RelatedTask) {
    if (busyId) return;
    setBusyId(task.id);
    try {
      const formData = new FormData();
      formData.set("task_id", task.id);
      const result = await deleteTask(formData);
      if (result?.error) {
        showToast(result.error, "error");
        return;
      }
      setConfirmId(null);
      showToast("Užduotis ištrinta");
      router.refresh();
    } finally {
      setBusyId(null);
    }
  }

  return (
    <div className="card space-y-3 p-4">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-navy-950">
          {title}
          {tasks.length > 0 && (
            <span className="ml-1.5 text-xs font-normal text-navy-950/45">{tasks.length}</span>
          )}
        </p>
        <Link
          href="/dashboard/tasks"
          className="shrink-0 text-xs font-medium whitespace-nowrap text-navy-950/50 hover:text-navy-950"
        >
          Visos →
        </Link>
      </div>

      {tasks.length === 0 ? (
        <p className="text-sm text-navy-950/40">{emptyText}</p>
      ) : (
        <ul className="space-y-2">
          {tasks.map((task) => {
            const done = task.status === "done";
            const busy = busyId === task.id;

            return (
              <li key={task.id} className="rounded-lg border border-navy-900/[0.06]">
                <div className="flex items-start gap-2 px-2.5 py-2">
                  <button
                    type="button"
                    onClick={() => toggleDone(task)}
                    disabled={busy}
                    title={done ? "Grąžinti į neatliktas" : "Pažymėti atlikta"}
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-md border text-xs transition-colors disabled:opacity-50 ${
                      done
                        ? "border-emerald-500 bg-emerald-500 text-white"
                        : "border-navy-900/20 text-transparent hover:border-emerald-500 hover:text-emerald-500"
                    }`}
                  >
                    ✓
                  </button>

                  <Link href={`/dashboard/tasks/${task.id}`} className="min-w-0 flex-1">
                    <span
                      className={`block truncate text-sm font-medium ${
                        done ? "text-navy-950/40 line-through" : "text-navy-950"
                      }`}
                    >
                      {task.title}
                    </span>
                    {dayLabel(task.end_time ?? task.start_time) && (
                      <span className="block text-xs text-navy-950/40">
                        {dayLabel(task.end_time ?? task.start_time)}
                      </span>
                    )}
                  </Link>

                  <div className="flex shrink-0 items-center gap-1">
                    <span className={`badge ${PRIORITY_BADGE_CLASSES[task.priority]}`}>
                      {PRIORITY_LABELS[task.priority] ?? task.priority}
                    </span>
                    <span className={`badge ${STATUS_BADGE_CLASSES[task.status]}`}>
                      {STATUS_LABELS[task.status] ?? task.status}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPreviewId((id) => (id === task.id ? null : task.id))}
                      title="Greita peržiūra"
                      className="rounded-md px-1.5 py-0.5 text-xs text-navy-950/40 hover:bg-navy-50 hover:text-navy-950"
                    >
                      👁
                    </button>
                    <button
                      aria-label="Ištrinti užduotį"
                      type="button"
                      onClick={() => setConfirmId(task.id)}
                      title="Ištrinti užduotį"
                      className="rounded-md px-1.5 py-0.5 text-xs text-navy-950/40 hover:bg-red-50 hover:text-red-600"
                    >
                      ✕
                    </button>
                  </div>
                </div>

                {previewId === task.id && (
                  <div className="space-y-1 border-t border-navy-900/[0.06] px-2.5 py-2 text-xs text-navy-950/70">
                    {task.start_time && (
                      <p>
                        <span className="text-navy-950/40">Pradžia: </span>
                        {dayLabel(task.start_time)}
                      </p>
                    )}
                    {task.location && (
                      <p>
                        <span className="text-navy-950/40">Vieta: </span>
                        {task.location}
                      </p>
                    )}
                    {task.description ? (
                      <p className="whitespace-pre-wrap">{task.description}</p>
                    ) : (
                      <p className="text-navy-950/35">Aprašymo nėra.</p>
                    )}
                    <Link
                      href={`/dashboard/tasks/${task.id}`}
                      className="inline-block font-medium text-navy-950/60 hover:underline"
                    >
                      Atidaryti užduotį →
                    </Link>
                  </div>
                )}

                {confirmId === task.id && (
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t border-red-200 bg-red-50 px-2.5 py-2">
                    <span className="text-xs text-red-900">Ištrinti šią užduotį negrįžtamai?</span>
                    <span className="flex gap-2">
                      <button
                        type="button"
                        onClick={() => setConfirmId(null)}
                        className="btn-secondary btn-sm"
                      >
                        Atšaukti
                      </button>
                      <button
                        type="button"
                        onClick={() => remove(task)}
                        disabled={busy}
                        className="btn-danger btn-sm disabled:opacity-60"
                      >
                        Ištrinti
                      </button>
                    </span>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
