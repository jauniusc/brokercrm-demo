"use client";

import { Select } from "@/app/dashboard/select";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { updateTask } from "./actions";
import { showToast } from "../toast";
import { OrgMembersPicker } from "../org-members-picker";
import { ContactList, ContactPicker, ObjectList } from "./task-pickers";
import { DateTimeFields } from "./task-fields";
import { TASK_PRIORITIES, PRIORITY_DOT_CLASSES } from "./task-constants";
import type { Task, ContactOption, ListingOption, Group } from "./task-constants";
import type { OrgMember } from "../get-org-members";
import { zonedDateTimeLocalValue as toDatetimeLocalValue } from "@/lib/time-zone";

// Each editor submits only its own field(s); updateTask writes nothing that
// isn't in the submitted form, so the rest of the task is left untouched.
function useFieldSave(taskId: string, close: () => void) {
  const router = useRouter();
  const [saving, setSaving] = useState(false);

  async function save(formData: FormData) {
    if (saving) return;
    formData.set("task_id", taskId);
    setSaving(true);
    try {
      const result = await updateTask(formData);
      if (result?.error) {
        showToast(result.error, "error");
        return;
      }
      close();
      router.refresh();
      showToast("Išsaugota");
    } finally {
      setSaving(false);
    }
  }

  return { save, saving };
}

function EditorActions({ saving, onCancel }: { saving: boolean; onCancel: () => void }) {
  return (
    <div className="mt-3 flex justify-end gap-2">
      <button type="button" onClick={onCancel} className="btn-secondary btn-sm">
        Atšaukti
      </button>
      <button type="submit" disabled={saving} className="btn-primary btn-sm disabled:opacity-60">
        {saving ? "Saugoma..." : "Išsaugoti"}
      </button>
    </div>
  );
}

export function ListingEditor({
  task,
  listings,
  close,
}: {
  task: Task;
  listings: ListingOption[];
  close: () => void;
}) {
  const { save, saving } = useFieldSave(task.id, close);
  // The list is open straight away and a click saves — no dropdown inside
  // the popover, and no separate "Išsaugoti".
  return (
    <div className={saving ? "pointer-events-none opacity-60" : ""}>
      <ObjectList
        listings={listings}
        value={task.listing_id}
        onPick={(option) => {
          if ((option?.id ?? null) === task.listing_id) return close();
          const formData = new FormData();
          formData.set("listing_id", option?.id ?? "");
          save(formData);
        }}
      />
    </div>
  );
}

export function ContactEditor({
  task,
  clients,
  partners,
  close,
}: {
  task: Task;
  clients: ContactOption[];
  partners: ContactOption[];
  close: () => void;
}) {
  const { save, saving } = useFieldSave(task.id, close);
  const [creating, setCreating] = useState(false);

  // A new person needs a few fields filled in, so that one is a form.
  if (creating) {
    return (
      <form action={save}>
        <ContactPicker
          clients={clients}
          partners={partners}
          defaultClientId={null}
          defaultPartnerId={null}
          defaultNew
        />
        <EditorActions saving={saving} onCancel={() => setCreating(false)} />
      </form>
    );
  }

  return (
    <div className={saving ? "pointer-events-none opacity-60" : ""}>
      <ContactList
        clients={clients}
        partners={partners}
        clientId={task.client_id}
        partnerId={task.partner_id}
        onNew={() => setCreating(true)}
        onPick={(option) => {
          const clientId = option?.kind === "client" ? option.id : null;
          const partnerId = option?.kind === "partner" ? option.id : null;
          if (clientId === task.client_id && partnerId === task.partner_id) return close();
          const formData = new FormData();
          formData.set("client_id", clientId ?? "");
          formData.set("partner_id", partnerId ?? "");
          save(formData);
        }}
      />
    </div>
  );
}

export function TermEditor({ task, close }: { task: Task; close: () => void }) {
  const { save, saving } = useFieldSave(task.id, close);
  return (
    <form action={save} className="space-y-2">
      <DateTimeFields
        compact
        defaultStart={toDatetimeLocalValue(new Date(task.start_time))}
        defaultEnd={task.end_time ? toDatetimeLocalValue(new Date(task.end_time)) : ""}
        defaultReminder={task.reminder_minutes}
      />
      <EditorActions saving={saving} onCancel={close} />
    </form>
  );
}

export function PriorityEditor({ task, close }: { task: Task; close: () => void }) {
  const { save, saving } = useFieldSave(task.id, close);
  return (
    <div className="space-y-0.5">
      {TASK_PRIORITIES.map((p) => {
        const current = p.value === task.priority;
        return (
          <button
            key={p.value}
            type="button"
            disabled={saving}
            onClick={() => {
              if (current) return close();
              const formData = new FormData();
              formData.set("priority", p.value);
              save(formData);
            }}
            className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-sm text-navy-950 hover:bg-navy-50 disabled:opacity-60 ${
              current ? "bg-navy-50 font-medium" : ""
            }`}
          >
            <span className="flex items-center gap-2">
              <span className={`h-2.5 w-2.5 rounded-full ${PRIORITY_DOT_CLASSES[p.value]}`} />
              {p.label}
            </span>
            {current && <span className="text-navy-900">✓</span>}
          </button>
        );
      })}
    </div>
  );
}

export function AssigneeEditor({
  task,
  orgMembers,
  groups,
  currentUserId,
  close,
}: {
  task: Task;
  orgMembers: OrgMember[];
  groups: Group[];
  currentUserId: string;
  close: () => void;
}) {
  const { save, saving } = useFieldSave(task.id, close);
  const [type, setType] = useState<"user" | "group">(task.assigned_group_id ? "group" : "user");
  // orgMembers excludes the current user, so "Man" is added as its own entry.
  const options: OrgMember[] = [
    { id: currentUserId, email: "Man", full_name: null, avatar_url: null },
    ...orgMembers,
  ];

  return (
    <form action={save} className="space-y-2">
      <div className="flex gap-4 text-xs text-navy-950/70">
        <label className="flex items-center gap-1.5">
          <input type="radio" checked={type === "user"} onChange={() => setType("user")} className="h-3.5 w-3.5" />
          Asmenys
        </label>
        <label className="flex items-center gap-1.5">
          <input type="radio" checked={type === "group"} onChange={() => setType("group")} className="h-3.5 w-3.5" />
          Grupė
        </label>
      </div>
      <input type="hidden" name="assignee_type" value={type} />

      {type === "user" ? (
        <OrgMembersPicker name="assigned_to" members={options} defaultSelected={task.assigned_to ?? []} />
      ) : groups.length > 0 ? (
        <Select name="assigned_group_id" required defaultValue={task.assigned_group_id ?? ""} className="field-input">
          <option value="">— pasirink grupę —</option>
          {groups.map((g) => (
            <option key={g.id} value={g.id}>
              {g.name}
            </option>
          ))}
        </Select>
      ) : (
        <p className="text-xs text-navy-950/50">Grupių dar nėra.</p>
      )}

      <EditorActions saving={saving} onCancel={close} />
    </form>
  );
}
