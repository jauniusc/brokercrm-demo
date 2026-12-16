"use client";

import { Select } from "@/app/dashboard/select";
import { useLayoutEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createTask, updateTask, deleteTask } from "../tasks/actions";
import { createGroup } from "../groups/actions";
import { showToast } from "../toast";
import { memberLabel } from "../member-label";
import type { OrgMember } from "../get-org-members";
import type { Group } from "../tasks/task-constants";
import { TASK_TYPE_LABELS } from "../tasks/task-constants";
import { DateTimeFields, TypePicker } from "../tasks/task-fields";
import { ContactPicker, ObjectPicker } from "../tasks/task-pickers";
import type { ContactOption, ListingOption } from "../tasks/task-constants";
import { zonedDateTimeLocalValue } from "@/lib/time-zone";
import { dateTimeValue, formatDayLabel, formatMinutes } from "./calendar-date-utils";
import { eventColor, LINE } from "./calendar-theme";
import type { LocalTask } from "./local-calendar";
import { useEscapeKey } from "../use-escape-key";

export const POPOVER_WIDTH = 320;
/** Only used before the card has been measured on screen. */
const ESTIMATED_HEIGHT = 440;
const MARGIN = 8;

export type PopoverState =
  | {
      mode: "create";
      day: string;
      startMinutes: number;
      endMinutes: number;
      pos: { x: number; y: number };
      taskType?: string;
    }
  | { mode: "edit"; task: LocalTask; pos: { x: number; y: number } };

/** Keeps the card on screen wherever it was opened from. */
export function clampPopoverPos(x: number, y: number) {
  if (typeof window === "undefined") return { x, y };
  const maxX = Math.max(window.innerWidth - POPOVER_WIDTH - MARGIN, MARGIN);
  const maxY = Math.max(window.innerHeight - ESTIMATED_HEIGHT - MARGIN, MARGIN);
  return { x: Math.min(Math.max(x, MARGIN), maxX), y: Math.min(Math.max(y, MARGIN), maxY) };
}

function Row({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div className="flex items-start gap-2.5">
      <span className="mt-1.5 w-4 shrink-0 text-center text-xs text-slate-400">{icon}</span>
      <div className="min-w-0 flex-1">{children}</div>
    </div>
  );
}

// The event editor: Notion Calendar opens the same small card whether you
// dragged out a new slot or clicked an existing event.
export function EventPopover({
  popover,
  orgMembers,
  groups,
  clients,
  listings,
  partners,
  currentUserId,
  defaultAssigneeId,
  canAssignOthers,
  onClose,
}: {
  popover: PopoverState;
  orgMembers: OrgMember[];
  groups: Group[];
  clients: ContactOption[];
  listings: ListingOption[];
  partners: ContactOption[];
  currentUserId: string;
  defaultAssigneeId: string;
  canAssignOthers: boolean;
  onClose: () => void;
}) {
  const router = useRouter();

  // One shared guard for the card, since it has two possible actions (the
  // main submit and the delete button's formAction) — either one firing
  // twice in quick succession is the same "created/deleted it twice" bug.
  const submittingRef = useRef(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const isEdit = popover.mode === "edit";
  // Matches the "Creators, owners and admins update tasks" RLS policy: an
  // assignee or group member can open a task here but can't save changes.
  const canEdit = !isEdit || popover.task.created_by === currentUserId || canAssignOthers;
  const isGroupTask = isEdit && Boolean(popover.task.assigned_group_id);
  // The card only has a single-person picker; a task with several assignees
  // keeps all of them unless it's edited in the full task window.
  const assignedToAll = isEdit ? (popover.task.assigned_to ?? []) : [];
  const hasSeveralAssignees = assignedToAll.length > 1;
  const [assigneeType, setAssigneeType] = useState<"user" | "group">(isGroupTask ? "group" : "user");
  const [showNewGroup, setShowNewGroup] = useState(false);
  const [newGroupName, setNewGroupName] = useState("");
  const [creatingGroup, setCreatingGroup] = useState(false);
  const [taskType, setTaskType] = useState(
    isEdit ? (popover.task.task_type ?? "") : (popover.taskType ?? ""),
  );

  // Dropping an event near the bottom of the screen used to put the card —
  // and its save button — below the fold. Measure it once it's on screen and
  // pull it back inside the window.
  const cardRef = useRef<HTMLFormElement>(null);
  const [pos, setPos] = useState(popover.pos);

  useLayoutEffect(() => {
    const el = cardRef.current;
    if (!el) return;
    const height = el.offsetHeight;
    const maxY = Math.max(window.innerHeight - height - MARGIN, MARGIN);
    const maxX = Math.max(window.innerWidth - el.offsetWidth - MARGIN, MARGIN);
    setPos({
      x: Math.min(Math.max(popover.pos.x, MARGIN), maxX),
      y: Math.min(Math.max(popover.pos.y, MARGIN), maxY),
    });
  }, [popover.pos]);

  // Esc closes, the way it does in Notion — unless a confirmation opened
  // on top of the card, which then closes first.
  useEscapeKey(onClose);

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

  // Each action returns { error } when it refuses; the card stays open so
  // nothing typed is lost.
  async function handleCreate(formData: FormData) {
    const result = await createTask(formData);
    if (result?.error) return showToast(result.error, "error");
    onClose();
    router.refresh();
    showToast("Užduotis sukurta");
  }

  async function handleUpdate(formData: FormData) {
    const result = await updateTask(formData);
    if (result?.error) return showToast(result.error, "error");
    onClose();
    router.refresh();
    showToast("Užduotis išsaugota");
  }

  async function handleDelete(formData: FormData) {
    const result = await deleteTask(formData);
    if (result?.error) return showToast(result.error, "error");
    onClose();
    router.refresh();
    showToast("Užduotis ištrinta");
  }

  async function handleCreateGroup() {
    const name = newGroupName.trim();
    if (!name || creatingGroup) return;
    setCreatingGroup(true);
    try {
      const formData = new FormData();
      formData.set("name", name);
      const result = await createGroup(formData);
      if (result?.error) {
        showToast(result.error, "error");
        return;
      }
      router.refresh();
      showToast(`Grupė "${name}" sukurta`);
      setNewGroupName("");
      setShowNewGroup(false);
    } finally {
      setCreatingGroup(false);
    }
  }

  const defaultTitle = isEdit
    ? popover.task.title
    : popover.taskType
      ? TASK_TYPE_LABELS[popover.taskType]
      : "";
  const defaultStart = isEdit
    ? zonedDateTimeLocalValue(new Date(popover.task.start_time))
    : dateTimeValue(popover.day, popover.startMinutes);
  const defaultEnd = isEdit
    ? popover.task.end_time
      ? zonedDateTimeLocalValue(new Date(popover.task.end_time))
      : ""
    : dateTimeValue(popover.day, popover.endMinutes);
  const defaultAssignee = isEdit ? (popover.task.assigned_to?.[0] ?? currentUserId) : defaultAssigneeId;
  const defaultGroupId = isEdit ? (popover.task.assigned_group_id ?? "") : "";

  // The slot the event occupies, spelled out in words — Notion's card leads
  // with the time, not with a pair of raw date fields.
  const slotLabel = isEdit
    ? null
    : `${formatDayLabel(popover.day)}, ${formatMinutes(popover.startMinutes)}–${formatMinutes(popover.endMinutes)}`;

  const color = eventColor(taskType || null);

  const mainAction = (formData: FormData) => guarded(isEdit ? handleUpdate : handleCreate, formData);
  const deleteAction = (formData: FormData) => guarded(handleDelete, formData);

  return (
    <>
      <div className="fixed inset-0 z-40" onClick={onClose} />
      <form
        ref={cardRef}
        action={mainAction}
        style={{ left: pos.x, top: pos.y, width: POPOVER_WIDTH, maxHeight: "calc(100vh - 16px)" }}
        className="fixed z-50 flex flex-col overflow-hidden rounded-xl border border-black/10 bg-white shadow-[0_12px_32px_rgba(15,23,42,0.18)]"
      >
        {isEdit && <input type="hidden" name="task_id" value={popover.task.id} />}

        {/* The header and the buttons stay put; only the fields scroll, so
            "Sukurti" is always visible however small the window is. */}
        <div className="min-h-0 flex-1 space-y-3 overflow-y-auto p-3.5">
          <div className="flex items-start gap-2.5">
            <span
              className="mt-2 h-2.5 w-2.5 shrink-0 rounded-full"
              style={{ backgroundColor: color.dot }}
            />
            <input
              type="text"
              name="title"
              required
              autoFocus
              disabled={!canEdit}
              defaultValue={defaultTitle}
              placeholder="Pavadinimas"
              className="min-w-0 flex-1 border-0 bg-transparent p-0 text-[15px] font-semibold text-slate-900 placeholder:text-slate-300 focus:outline-none"
            />
          </div>

          {slotLabel && <p className="pl-[26px] text-xs font-medium text-slate-500">{slotLabel}</p>}

          <div className="space-y-2.5 border-t pt-3" style={{ borderColor: LINE }}>
            <fieldset disabled={!canEdit} className="w-full min-w-0 space-y-2.5">
              <Row icon="🏷️">
                <TypePicker defaultValue={taskType} onChange={setTaskType} />
              </Row>

              <Row icon="🕑">
                <DateTimeFields
                  compact
                  defaultStart={defaultStart}
                  defaultEnd={defaultEnd}
                  defaultReminder={isEdit ? (popover.task.reminder_minutes ?? null) : null}
                />
              </Row>

              <Row icon="🏠">
                <ObjectPicker
                  listings={listings}
                  defaultValue={isEdit ? (popover.task.listing_id ?? null) : null}
                />
              </Row>

              <Row icon="👥">
                <ContactPicker
                  clients={clients}
                  partners={partners}
                  defaultClientId={isEdit ? (popover.task.client_id ?? null) : null}
                  defaultPartnerId={isEdit ? (popover.task.partner_id ?? null) : null}
                />
              </Row>

              <Row icon="📍">
                <input
                  type="text"
                  name="location"
                  defaultValue={isEdit ? (popover.task.location ?? "") : ""}
                  placeholder="Vieta (nebūtina)"
                  className="w-full rounded-md border border-black/10 bg-white px-2 py-1.5 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
                />
              </Row>

              {canAssignOthers ? (
                <Row icon="👤">
                  <div className="mb-1.5 flex gap-3 text-[11px] text-slate-500">
                    <label className="flex items-center gap-1.5">
                      <input
                        type="radio"
                        checked={assigneeType === "user"}
                        onChange={() => setAssigneeType("user")}
                        className="h-3 w-3"
                      />
                      Asmuo
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="radio"
                        checked={assigneeType === "group"}
                        onChange={() => setAssigneeType("group")}
                        className="h-3 w-3"
                      />
                      Grupė
                    </label>
                  </div>
                  <input type="hidden" name="assignee_type" value={assigneeType} />

                  {assigneeType === "user" ? (
                    hasSeveralAssignees ? (
                      <>
                        {assignedToAll.map((userId) => (
                          <input key={userId} type="hidden" name="assigned_to" value={userId} />
                        ))}
                        <p className="rounded-md bg-slate-50 px-2 py-1.5 text-[11px] text-slate-500">
                          Keli vykdytojai — juos keisk užduoties lange.
                        </p>
                      </>
                    ) : (
                      <Select
                        name="assigned_to"
                        defaultValue={defaultAssignee}
                        aria-label="Vykdytojas"
                        className="w-full rounded-md border border-black/10 bg-white px-2 py-1.5 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
                      >
                        <option value={currentUserId}>Man</option>
                        {orgMembers.map((m) => (
                          <option key={m.id} value={m.id}>
                            {memberLabel(m.full_name, m.email)}
                          </option>
                        ))}
                      </Select>
                    )
                  ) : (
                    <div className="space-y-1.5">
                      <Select
                        name="assigned_group_id"
                        defaultValue={defaultGroupId}
                        required
                        aria-label="Grupė"
                        className="w-full rounded-md border border-black/10 bg-white px-2 py-1.5 text-xs text-slate-800 focus:border-slate-400 focus:outline-none"
                      >
                        <option value="">— pasirink grupę —</option>
                        {groups.map((g) => (
                          <option key={g.id} value={g.id}>
                            {g.name}
                          </option>
                        ))}
                      </Select>

                      {showNewGroup ? (
                        <div className="flex gap-1">
                          <input
                            type="text"
                            value={newGroupName}
                            onChange={(e) => setNewGroupName(e.target.value)}
                            placeholder="Naujos grupės pavadinimas"
                            className="min-w-0 flex-1 rounded-md border border-black/10 px-2 py-1.5 text-xs focus:border-slate-400 focus:outline-none"
                          />
                          <button
                            type="button"
                            onClick={handleCreateGroup}
                            disabled={creatingGroup || !newGroupName.trim()}
                            className="shrink-0 rounded-md bg-slate-900 px-2.5 text-xs font-semibold text-white disabled:opacity-50"
                          >
                            {creatingGroup ? "..." : "OK"}
                          </button>
                        </div>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setShowNewGroup(true)}
                          className="text-[11px] font-medium text-slate-500 hover:text-slate-900 hover:underline"
                        >
                          + Nauja grupė
                        </button>
                      )}
                    </div>
                  )}
                </Row>
              ) : (
                // A new task by a broker is theirs; an existing one keeps its
                // assignees — the server only writes fields the form sends.
                !isEdit && <input type="hidden" name="assigned_to" value={currentUserId} />
              )}
            </fieldset>
          </div>
        </div>

        <div
          className="flex shrink-0 items-center justify-between gap-2 border-t bg-white px-3.5 py-2.5"
          style={{ borderColor: LINE }}
        >
          <div className="flex items-center gap-2">
            {isEdit && canEdit && (
              <button
                type="submit"
                formAction={deleteAction}
                disabled={isSubmitting}
                title="Ištrinti"
                className="rounded-md px-2 py-1 text-xs font-medium text-red-600 hover:bg-red-50 disabled:pointer-events-none disabled:opacity-50"
              >
                Ištrinti
              </button>
            )}
            {isEdit && (
              <Link
                href={`/dashboard/tasks/${popover.task.id}`}
                className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100 hover:text-slate-900"
              >
                Atidaryti
              </Link>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md px-2 py-1 text-xs font-medium text-slate-500 hover:bg-slate-100"
            >
              Atšaukti
            </button>
            {canEdit && (
              <button
                type="submit"
                disabled={isSubmitting}
                className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {isSubmitting ? "..." : isEdit ? "Išsaugoti" : "Sukurti"}
              </button>
            )}
          </div>
        </div>
      </form>
    </>
  );
}
