"use client";

import { Select } from "@/app/dashboard/select";
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { createTask, updateTask, deleteTask, listTaskAttachments } from "./actions";
import { suggestTaskTitle } from "./ai-actions";
import { showToast } from "../toast";
import type { Task, ContactOption, LinkOption, ListingOption, Group } from "./task-constants";
import type { OrgMember } from "../get-org-members";
import type { TaskAttachment } from "./get-task-attachments";
import { OrgMembersPicker } from "../org-members-picker";
import { DeleteWithCodeButton } from "../delete-with-code-button";
import { TaskAttachments } from "./task-attachments";
import { ObjectPicker, ContactPicker, TemplatePicker } from "./task-pickers";
import { DateTimeFields, PrioritySelect, StatusToggle, TypePicker } from "./task-fields";
import { nextZonedHour, zonedDateTimeLocalValue as toDatetimeLocalValue } from "@/lib/time-zone";
import { useEscapeKey } from "../use-escape-key";

/** Values the AI panel can pre-fill a new task with. */
export type TaskPrefill = {
  title?: string;
  task_type?: string;
  start?: string;
  end?: string;
  priority?: string;
  location?: string;
  reminder_minutes?: number | null;
  client_id?: string | null;
  partner_id?: string | null;
  listing_id?: string | null;
};

type TaskFormProps = {
  task: Task | null;
  orgId: string;
  orgMembers: OrgMember[];
  groups: Group[];
  clients: ContactOption[];
  listings: ListingOption[];
  partners: ContactOption[];
  templates: LinkOption[];
  currentUserId: string;
  canAssignOthers: boolean;
  prefill?: TaskPrefill | null;
};

// The full task form. "modal" is the pop-up used to create a task; "page"
// is the task's own page, where every editable field sits directly on the
// page and saving keeps you there.
export function TaskForm({
  task,
  orgId,
  orgMembers,
  groups,
  clients,
  listings,
  partners,
  templates,
  currentUserId,
  canAssignOthers,
  prefill,
  variant,
  onClose,
  closeRequestRef,
}: TaskFormProps & {
  variant: "modal" | "page";
  onClose?: () => void;
  // Lets the surrounding modal's backdrop and Escape go through the same
  // "discard what you typed?" check as the form's own close button.
  closeRequestRef?: React.RefObject<(() => void) | null>;
}) {
  const router = useRouter();
  const isEdit = task !== null;
  const isPage = variant === "page";
  const [assigneeType, setAssigneeType] = useState<"user" | "group">(
    task?.assigned_group_id ? "group" : "user",
  );

  // The task page shows attachments in their own card, so only the modal
  // loads them here.
  const [attachments, setAttachments] = useState<TaskAttachment[]>([]);
  useEffect(() => {
    if (!task || isPage) return;
    listTaskAttachments(task.id).then(setAttachments);
  }, [task, isPage]);

  const [title, setTitle] = useState(task?.title ?? prefill?.title ?? "");
  const [taskType, setTaskType] = useState(task?.task_type ?? prefill?.task_type ?? "");
  const [suggesting, setSuggesting] = useState(false);

  // What the title suggestion is about — kept in state because both pickers
  // feed it.
  const [contactName, setContactName] = useState(() => {
    const found =
      [...clients, ...partners].find(
        (c) =>
          (c.kind === "client" && c.id === (task?.client_id ?? prefill?.client_id)) ||
          (c.kind === "partner" && c.id === (task?.partner_id ?? prefill?.partner_id)),
      ) ?? null;
    return found?.label ?? "";
  });
  const [listingName, setListingName] = useState(
    () => listings.find((l) => l.id === (task?.listing_id ?? prefill?.listing_id))?.label ?? "",
  );
  const [location, setLocation] = useState(task?.location ?? prefill?.location ?? "");

  async function handleSuggestTitle() {
    if (suggesting) return;
    setSuggesting(true);
    try {
      const result = await suggestTaskTitle({
        taskType,
        contactName,
        listingName,
        location,
      });
      if ("error" in result) {
        showToast(result.error, "error");
        return;
      }
      setTitle(result.title);
    } finally {
      setSuggesting(false);
    }
  }

  function requestClose() {
    if (!isEdit && title.trim() && !window.confirm("Atšaukti naujos užduoties kūrimą? Įvesti duomenys bus prarasti.")) {
      return;
    }
    onClose?.();
  }

  useEffect(() => {
    if (!closeRequestRef) return;
    closeRequestRef.current = requestClose;
    return () => {
      closeRequestRef.current = null;
    };
  });

  // "Man" isn't in orgMembers (that list excludes the current user), so the
  // people-picker needs a synthetic self entry merged in.
  const assigneeOptions: OrgMember[] = [
    { id: currentUserId, email: "Man", full_name: null, avatar_url: null },
    ...orgMembers,
  ];

  // One shared guard for the form, since it has two possible actions (the
  // main submit, and the delete button's formAction) — either one firing
  // twice in quick succession is the same "created/deleted it twice" bug.
  const submittingRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  async function guarded(fn: (formData: FormData) => Promise<void>, formData: FormData) {
    if (submittingRef.current) return;
    submittingRef.current = true;
    setIsSubmitting(true);
    try {
      await fn(formData);
    } finally {
      submittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  // Each action returns { error } when it refuses; the form stays as it is
  // so nothing typed is lost.
  async function handleCreate(formData: FormData) {
    const result = await createTask(formData);
    if (result?.error) return showToast(result.error, "error");
    onClose?.();
    router.refresh();
    showToast("Užduotis sukurta");
  }

  async function handleUpdate(formData: FormData) {
    const result = await updateTask(formData);
    if (result?.error) return showToast(result.error, "error");
    if (!isPage) onClose?.();
    router.refresh();
    showToast("Užduotis išsaugota");
  }

  async function handleDelete(formData: FormData) {
    const result = await deleteTask(formData);
    if (result?.error) return showToast(result.error, "error");
    showToast("Užduotis ištrinta");
    if (isPage) {
      router.push("/dashboard/tasks");
      return;
    }
    onClose?.();
    router.refresh();
  }

  const mainAction = (formData: FormData) =>
    guarded(isEdit ? handleUpdate : handleCreate, formData);
  const deleteAction = (formData: FormData) => guarded(handleDelete, formData);

  const now = new Date();
  const defaultStart = task
    ? toDatetimeLocalValue(new Date(task.start_time))
    : prefill?.start
      ? prefill.start
      // Not "now": a task starting this minute already counts as overdue by
      // the time the form is filled in and saved.
      : toDatetimeLocalValue(nextZonedHour(now));
  const defaultEnd = task?.end_time
    ? toDatetimeLocalValue(new Date(task.end_time))
    : (prefill?.end ?? "");

  return (
    <form
      action={mainAction}
      className={
        isPage
          ? "card space-y-4 p-6"
          : "card relative z-10 flex max-h-[88vh] w-full max-w-lg flex-col p-0"
      }
    >
      {!isPage && (
        <div className="flex shrink-0 items-center justify-between border-b border-navy-900/[0.07] px-5 py-3">
          <p className="text-sm font-semibold text-navy-950">
            {isEdit ? "Redaguoti užduotį" : "Nauja užduotis"}
          </p>
          <button
            aria-label="Uždaryti"
            type="button"
            onClick={requestClose}
            className="rounded-full px-2 py-1 text-sm text-navy-950/40 hover:bg-navy-50"
          >
            ✕
          </button>
        </div>
      )}

      {/* Everything between the header and the footer scrolls, so the save
          button stays visible however long the form gets. */}
      <div className={isPage ? "space-y-4" : "min-h-0 flex-1 space-y-4 overflow-y-auto px-5 py-4"}>
        {isEdit && <input type="hidden" name="task_id" value={task.id} />}

        <div>
          <label className="field-label">Ką darysime?</label>
          <TypePicker defaultValue={taskType} onChange={setTaskType} />
        </div>

        <div>
          <label className="field-label">Pavadinimas</label>
          <div className="flex gap-1.5">
            <input
              type="text"
              name="title"
              required
              autoFocus={!isPage}
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Pvz. Paskambinti Jonui dėl Kauno g. 15"
              className={`field-input ${isPage ? "text-base font-semibold" : ""}`}
            />
            <button
              type="button"
              onClick={handleSuggestTitle}
              disabled={suggesting}
              title="Pasiūlyti pavadinimą pagal tipą, kontaktą ir objektą"
              className="shrink-0 rounded-xl border border-navy-200 px-3 text-sm font-semibold text-navy-900 transition-colors hover:bg-navy-50 disabled:opacity-50"
            >
              {suggesting ? "…" : "✨"}
            </button>
          </div>
        </div>

        {/* Who and what the task is about sits right under its name. */}
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          <ObjectPicker
            listings={listings}
            defaultValue={task?.listing_id ?? prefill?.listing_id ?? null}
            onChange={(option) => setListingName(option?.label ?? "")}
          />
          <ContactPicker
            clients={clients}
            partners={partners}
            defaultClientId={task?.client_id ?? prefill?.client_id ?? null}
            defaultPartnerId={task?.partner_id ?? prefill?.partner_id ?? null}
            onChange={(option) => setContactName(option?.label ?? "")}
          />
        </div>

        <div>
          <label className="field-label">Vieta (nebūtina)</label>
          <input
            type="text"
            name="location"
            value={location}
            onChange={(e) => setLocation(e.target.value)}
            placeholder="Pvz. Kauno g. 15, prie įėjimo"
            className="field-input"
          />
        </div>

        <DateTimeFields
          defaultStart={defaultStart}
          defaultEnd={defaultEnd}
          defaultReminder={task?.reminder_minutes ?? prefill?.reminder_minutes ?? null}
        />

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label className="field-label">Prioritetas</label>
            <PrioritySelect defaultValue={task?.priority ?? prefill?.priority ?? "medium"} />
          </div>
          {isEdit && (
            <div>
              <label className="field-label">Statusas</label>
              <StatusToggle defaultValue={task?.status ?? "todo"} />
            </div>
          )}
        </div>

        {/* Owner/admin choose the assignees already while creating. Anyone
            else's new task is created for themselves, and their edits leave
            the assignees untouched (nothing submitted). */}
        {canAssignOthers ? (
          <div>
            <label className="field-label">Priskirti</label>
            <div className="mb-1.5 flex gap-4 text-xs text-navy-950/70">
              <label className="flex items-center gap-1.5">
                <input
                  type="radio"
                  checked={assigneeType === "user"}
                  onChange={() => setAssigneeType("user")}
                  className="h-3.5 w-3.5"
                />
                Asmuo (galima kelis)
              </label>
              <label className="flex items-center gap-1.5">
                <input
                  type="radio"
                  checked={assigneeType === "group"}
                  onChange={() => setAssigneeType("group")}
                  className="h-3.5 w-3.5"
                />
                Grupė
              </label>
            </div>
            <input type="hidden" name="assignee_type" value={assigneeType} />

            {assigneeType === "user" ? (
              <OrgMembersPicker
                name="assigned_to"
                members={assigneeOptions}
                defaultSelected={task?.assigned_to ?? [currentUserId]}
              />
            ) : (
              <Select
                name="assigned_group_id"
                defaultValue={task?.assigned_group_id ?? ""}
                required
                className="field-input"
              >
                <option value="">— pasirink grupę —</option>
                {groups.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name}
                  </option>
                ))}
              </Select>
            )}
          </div>
        ) : isEdit ? null : (
          <>
            <input type="hidden" name="assignee_type" value="user" />
            <input type="hidden" name="assigned_to" value={currentUserId} />
          </>
        )}

        {isEdit && (
          <div>
            <label className="field-label">Dalintis su (tik peržiūra)</label>
            {/* An empty picker submits nothing; this tells the server the
                list itself was on the form, so clearing it is saved too. */}
            <input type="hidden" name="shared_with__present" value="1" />
            <OrgMembersPicker
              name="shared_with"
              members={orgMembers}
              defaultSelected={task?.shared_with ?? []}
            />
          </div>
        )}

        <div>
          <label className="field-label">Dokumentai</label>
          <TemplatePicker templates={templates} />
        </div>

        {isEdit && !isPage && (
          <TaskAttachments orgId={orgId} taskId={task.id} attachments={attachments} />
        )}

        {/* Free text last: the form is filled top-down, and the comment is
            the part a broker writes once everything else is set. */}
        <div>
          <label className="field-label">Komentaras (nebūtina)</label>
          <textarea
            name="description"
            rows={isPage ? 4 : 3}
            defaultValue={task?.description ?? ""}
            className="field-input"
          />
        </div>
      </div>

      <div
        className={`flex shrink-0 items-center justify-between gap-3 ${
          isPage ? "border-t border-navy-900/10 pt-4" : "border-t border-navy-900/[0.07] px-5 py-3"
        }`}
      >
        {isEdit && (task.created_by === currentUserId || canAssignOthers) ? (
          <DeleteWithCodeButton
            confirmText="Bus negrįžtamai ištrinta ši užduotis."
            confirmValue={task.title}
            formAction={deleteAction}
            disabled={isSubmitting}
            className="text-xs font-medium text-red-600 hover:underline disabled:pointer-events-none disabled:opacity-50"
          >
            Ištrinti
          </DeleteWithCodeButton>
        ) : (
          <span />
        )}
        <button
          type="submit"
          disabled={isSubmitting}
          className="btn-primary disabled:cursor-not-allowed disabled:opacity-60"
        >
          {isSubmitting ? "Saugoma..." : isEdit ? (isPage ? "Išsaugoti pakeitimus" : "Išsaugoti") : "Sukurti"}
        </button>
      </div>
    </form>
  );
}

export function TaskModal({ onClose, ...props }: TaskFormProps & { onClose: () => void }) {
  const closeRequestRef = useRef<(() => void) | null>(null);
  const requestClose = () => (closeRequestRef.current ?? onClose)();
  useEscapeKey(requestClose);
  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/40 p-4 sm:items-center">
      <div className="absolute inset-0" onClick={requestClose} />
      <TaskForm {...props} variant="modal" onClose={onClose} closeRequestRef={closeRequestRef} />
    </div>
  );
}
