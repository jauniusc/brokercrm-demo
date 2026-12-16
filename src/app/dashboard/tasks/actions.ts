"use server";

import { dbError } from "@/lib/db-error";

import { getAuthUser } from "@/lib/auth";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { toActionResult, type ActionResult } from "@/lib/action-result";
import { parseZonedDateTime } from "@/lib/time-zone";
import { normalizePhone } from "@/lib/phone";
import { getTaskAttachments } from "./get-task-attachments";
import {
  pushTaskToGoogle,
  updateGoogleTaskEvent,
  deleteGoogleTaskEvent,
  type PushableTask,
} from "@/lib/google-calendar";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function requireOrgMember() {
  const supabase = await createClient();

  const user = await getAuthUser();

  if (!user) redirect("/login?redirect=/dashboard");

  const { data: profile } = await supabase
    .from("profiles")
    .select("org_id, role")
    .eq("id", user.id)
    .single();

  if (!profile?.org_id) {
    throw new Error("Paskyra nepriklauso jokiai organizacijai.");
  }

  return {
    supabase,
    user,
    orgId: profile.org_id as string,
    role: (profile.role as string | null) ?? "agent",
  };
}

function optionalId(formData: FormData, name: string) {
  return String(formData.get(name) ?? "").trim() || null;
}

// Form times come from the date + time fields with no zone attached; they're
// Lithuanian wall-clock time regardless of where the server runs.
function parseInstant(raw: string) {
  const date = parseZonedDateTime(raw);
  if (Number.isNaN(date.getTime())) throw new Error("Neteisinga data ar laikas.");
  return date;
}

function requiredInstant(formData: FormData, name: string) {
  const raw = String(formData.get(name) ?? "").trim();
  if (!raw) throw new Error("Pradžios laikas privalomas.");
  return parseInstant(raw);
}

function optionalInstant(formData: FormData, name: string) {
  const raw = String(formData.get(name) ?? "").trim();
  return raw ? parseInstant(raw) : null;
}

/** Minutes before the start to remind, or null when there's no reminder. */
function parseReminder(formData: FormData) {
  const raw = String(formData.get("reminder_minutes") ?? "").trim();
  if (!raw) return null;
  const minutes = Number(raw);
  if (!Number.isFinite(minutes) || minutes < 0 || minutes > 20160) return null;
  return Math.round(minutes);
}

// ---------------------------------------------------------------------------
// Google Calendar sync
// ---------------------------------------------------------------------------

type SyncableTask = PushableTask & {
  id: string;
  created_by: string | null;
  assigned_to: string[] | null;
};

const SYNC_COLUMNS =
  "id, title, description, start_time, end_time, location, reminder_minutes, created_by, assigned_to";

// Whose Google Calendar carries a task: its creator and each individually
// assigned broker — the person actually going to the viewing. Group
// assignments aren't fanned out to every member of the group.
function calendarUserIds(task: SyncableTask) {
  return Array.from(
    new Set([task.created_by, ...(task.assigned_to ?? [])].filter((id): id is string => Boolean(id))),
  );
}

async function syncTaskEvents(task: SyncableTask) {
  const admin = createAdminClient();

  const { data: existingRows } = await admin
    .from("task_google_events")
    .select("user_id, google_event_id")
    .eq("task_id", task.id);

  const existing = new Map(
    (existingRows ?? []).map((row) => [row.user_id as string, row.google_event_id as string]),
  );
  const wanted = new Set(calendarUserIds(task));

  for (const [userId, eventId] of existing) {
    if (wanted.has(userId)) continue;
    await deleteGoogleTaskEvent(userId, eventId);
    await admin.from("task_google_events").delete().eq("task_id", task.id).eq("user_id", userId);
  }

  for (const userId of wanted) {
    const eventId = existing.get(userId);

    if (eventId) {
      await updateGoogleTaskEvent(userId, eventId, task);
      continue;
    }

    const newEventId = await pushTaskToGoogle(userId, task);
    if (newEventId) {
      await admin
        .from("task_google_events")
        .insert({ task_id: task.id, user_id: userId, google_event_id: newEventId });
    }
  }
}

// Google calls run after the response is sent, so saving a task never waits
// on Google. The task is already saved, so a failure here is logged rather
// than surfaced.
function scheduleGoogleSync(tasks: SyncableTask[]) {
  if (tasks.length === 0) return;

  after(async () => {
    for (const task of tasks) {
      try {
        await syncTaskEvents(task);
      } catch (err) {
        console.error("Google Calendar sync failed for task", task.id, err);
      }
    }
  });
}

// Cleanup for deleted tasks: their Google events, and their attachment
// files — which can no longer pass the storage policy (it requires the task
// to exist), so they're removed with the service role once the delete itself
// has succeeded under the user's own permissions.
function scheduleDeletedTaskCleanup(
  events: { user_id: string; google_event_id: string }[],
  attachmentFolders: string[],
) {
  if (events.length === 0 && attachmentFolders.length === 0) return;

  after(async () => {
    for (const event of events) {
      await deleteGoogleTaskEvent(event.user_id, event.google_event_id);
    }

    const admin = createAdminClient();
    for (const folder of attachmentFolders) {
      const { data: files } = await admin.storage.from("task-attachments").list(folder);
      if (files && files.length > 0) {
        await admin.storage
          .from("task-attachments")
          .remove(files.map((file) => `${folder}/${file.name}`));
      }
    }
  });
}

function revalidateTaskPaths() {
  revalidatePath("/dashboard");
  revalidatePath("/dashboard/tasks");
  revalidatePath("/dashboard/calendar");
  revalidatePath("/dashboard/clients", "layout");
  revalidatePath("/dashboard/listings", "layout");
}

function assigneeFields(formData: FormData, fallbackToSelf: string | null) {
  const assigneeType = String(formData.get("assignee_type") ?? "user");

  if (assigneeType === "group") {
    const groupId = optionalId(formData, "assigned_group_id");
    return { assigned_to: null, assigned_group_id: groupId };
  }

  const assignedTo = Array.from(
    new Set(formData.getAll("assigned_to").map(String).filter(Boolean)),
  );
  if (assignedTo.length === 0 && fallbackToSelf) assignedTo.push(fallbackToSelf);

  return { assigned_to: assignedTo.length > 0 ? assignedTo : null, assigned_group_id: null };
}

function isSelfOnly(assignedTo: string[] | null, userId: string) {
  return assignedTo !== null && assignedTo.length === 1 && assignedTo[0] === userId;
}

// A contact typed straight into the task form is created first and linked
// in its place, so the broker doesn't have to leave the task to add a person.
async function newContactLink(
  supabase: SupabaseServerClient,
  orgId: string,
  userId: string,
  formData: FormData,
): Promise<{ client_id: string | null; partner_id: string | null } | null> {
  const type = String(formData.get("contact_new_type") ?? "");
  if (type !== "client" && type !== "partner") return null;

  const name = String(formData.get("contact_new_name") ?? "").trim();
  if (!name) throw new Error("Įrašykite naujo kontakto vardą.");
  const phone = normalizePhone(optionalId(formData, "contact_new_phone"));
  const email = optionalId(formData, "contact_new_email");

  if (type === "client") {
    const [firstName, ...rest] = name.split(/\s+/);
    const { data, error } = await supabase
      .from("clients")
      .insert({
        org_id: orgId,
        created_by: userId,
        first_name: firstName,
        last_name: rest.join(" ") || null,
        phone,
        email,
      })
      .select("id")
      .single();
    if (error) throw dbError(error);
    revalidatePath("/dashboard/clients");
    return { client_id: data.id as string, partner_id: null };
  }

  const category = String(formData.get("contact_new_category") ?? "").trim();
  if (!category) throw new Error("Pasirinkite specialisto kategoriją.");
  const { data, error } = await supabase
    .from("partners")
    .insert({ org_id: orgId, created_by: userId, name, category, phone, email })
    .select("id")
    .single();
  if (error) throw dbError(error);
  revalidatePath("/dashboard/partners");
  return { client_id: null, partner_id: data.id as string };
}

// Documents copied from the agency's template library land as ordinary task
// attachments, so they sit next to whatever else the task carries and can be
// downloaded, replaced or deleted the same way.
async function attachTemplates(
  supabase: SupabaseServerClient,
  orgId: string,
  taskId: string,
  templateIds: string[],
) {
  if (templateIds.length === 0) return;

  const { data: templates } = await supabase
    .from("request_templates")
    .select("id, title, body")
    .in("id", templateIds);

  for (const template of templates ?? []) {
    const safeName = String(template.title).replace(/[^a-zA-Z0-9._-]/g, "_").slice(0, 80) || "sablonas";
    const path = `${orgId}/${taskId}/${Date.now()}-${safeName}.txt`;
    const { error } = await supabase.storage
      .from("task-attachments")
      .upload(path, new Blob([String(template.body)], { type: "text/plain;charset=utf-8" }), {
        contentType: "text/plain;charset=utf-8",
      });
    if (error) console.error("Failed to attach template to task", taskId, error);
  }
}

function templateIds(formData: FormData) {
  return formData.getAll("template_ids").map(String).filter((id) => UUID_RE.test(id));
}

export async function createTask(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase, user, orgId, role } = await requireOrgMember();

    const title = String(formData.get("title") ?? "").trim();
    if (!title) throw new Error("Pavadinimas privalomas.");

    const startDate = requiredInstant(formData, "start_time");
    const endDate = optionalInstant(formData, "end_time");
    if (endDate && endDate < startDate) {
      throw new Error("Pabaiga negali būti anksčiau už pradžią.");
    }

    const { assigned_to, assigned_group_id } = assigneeFields(formData, user.id);
    const canAssignOthers = role === "owner" || role === "admin";

    if (!canAssignOthers && (assigned_group_id !== null || !isSelfOnly(assigned_to, user.id))) {
      throw new Error("Tik savininkas arba administratorius gali priskirti užduotis kitiems.");
    }

    const sharedWith = formData.getAll("shared_with").map(String).filter(Boolean);
    const newContact = await newContactLink(supabase, orgId, user.id, formData);

    const { data: inserted, error } = await supabase
      .from("tasks")
      .insert({
        org_id: orgId,
        created_by: user.id,
        assigned_to,
        assigned_group_id,
        shared_with: sharedWith.length > 0 ? sharedWith : null,
        title,
        description: optionalId(formData, "description"),
        status: String(formData.get("status") ?? "todo"),
        priority: String(formData.get("priority") ?? "medium"),
        term: String(formData.get("term") ?? "short"),
        task_type: optionalId(formData, "task_type"),
        location: optionalId(formData, "location"),
        reminder_minutes: parseReminder(formData),
        client_id: optionalId(formData, "client_id"),
        listing_id: optionalId(formData, "listing_id"),
        partner_id: optionalId(formData, "partner_id"),
        ...newContact,
        start_time: startDate.toISOString(),
        end_time: endDate ? endDate.toISOString() : null,
      })
      .select(SYNC_COLUMNS)
      .single();
    if (error) throw dbError(error);

    await attachTemplates(supabase, orgId, inserted.id as string, templateIds(formData));

    scheduleGoogleSync([inserted]);
    revalidateTaskPaths();
  });
}

export async function updateTask(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase, user, orgId, role } = await requireOrgMember();

    const taskId = String(formData.get("task_id") ?? "");
    if (!taskId) throw new Error("Trūksta užduoties ID.");

    const canAssignOthers = role === "owner" || role === "admin";

    // Only fields present in the submitted form are written. The calendar
    // card edits a handful of fields; filling in defaults for the rest would
    // wipe a task's description, links, sharing, status and type whenever it
    // was edited from the calendar.
    const fields: Record<string, unknown> = {};

    if (formData.has("title")) {
      const title = String(formData.get("title") ?? "").trim();
      if (!title) throw new Error("Pavadinimas privalomas.");
      fields.title = title;
    }

    if (formData.has("description")) fields.description = optionalId(formData, "description");
    if (formData.has("location")) fields.location = optionalId(formData, "location");
    if (formData.has("reminder_minutes")) fields.reminder_minutes = parseReminder(formData);

    const startDate = formData.has("start_time") ? requiredInstant(formData, "start_time") : null;
    const endDate = formData.has("end_time") ? optionalInstant(formData, "end_time") : undefined;
    if (startDate) fields.start_time = startDate.toISOString();
    if (endDate !== undefined) fields.end_time = endDate ? endDate.toISOString() : null;
    if (startDate && endDate && endDate < startDate) {
      throw new Error("Pabaiga negali būti anksčiau už pradžią.");
    }

    for (const name of ["status", "priority", "term"] as const) {
      if (formData.has(name)) fields[name] = String(formData.get(name));
    }

    if (formData.has("task_type")) fields.task_type = optionalId(formData, "task_type");
    if (formData.has("client_id")) fields.client_id = optionalId(formData, "client_id");
    if (formData.has("listing_id")) fields.listing_id = optionalId(formData, "listing_id");
    if (formData.has("partner_id")) fields.partner_id = optionalId(formData, "partner_id");
    const newContact = await newContactLink(supabase, orgId, user.id, formData);
    if (newContact) Object.assign(fields, newContact);

    if (formData.has("assignee_type") || formData.has("assigned_to") || formData.has("assigned_group_id")) {
      const { assigned_to, assigned_group_id } = assigneeFields(formData, null);

      if (!canAssignOthers && (assigned_group_id !== null || !isSelfOnly(assigned_to, user.id))) {
        throw new Error("Tik savininkas arba administratorius gali priskirti užduotis kitiems.");
      }

      fields.assigned_to = assigned_to;
      fields.assigned_group_id = assigned_group_id;
    }

    // A people-picker with nobody ticked submits nothing at all, so a form
    // that shows the sharing picker also sends this marker, meaning "save
    // the list as submitted, even if it's empty".
    if (formData.has("shared_with__present")) {
      const sharedWith = formData.getAll("shared_with").map(String).filter(Boolean);
      fields.shared_with = sharedWith.length > 0 ? sharedWith : null;
    }

    // Not .single() — an update this user's RLS policy silently filters out
    // (no permission) returns zero rows with no error.
    const { data: updatedRows, error } = await supabase
      .from("tasks")
      .update(fields)
      .eq("id", taskId)
      .select(SYNC_COLUMNS);

    if (error) throw dbError(error);

    const updated = updatedRows?.[0];
    if (!updated) {
      throw new Error("Neturi teisės redaguoti šios užduoties.");
    }

    await attachTemplates(supabase, orgId, taskId, templateIds(formData));

    scheduleGoogleSync([updated]);
    revalidateTaskPaths();
  });
}

// Used for the quick-peek side panel — edits status/priority/term inline
// without opening the full modal. Goes through a security-definer RPC so an
// assignee who didn't create the task can still update its status.
export async function updateTaskQuickFields(
  taskId: string,
  fields: Partial<{ status: string; priority: string; term: string }>,
): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase } = await requireOrgMember();

    const { error } = await supabase.rpc("update_task_quick_fields", {
      p_task_id: taskId,
      p_status: fields.status ?? null,
      p_priority: fields.priority ?? null,
      p_term: fields.term ?? null,
    });

    if (error) {
      if (error.message.includes("Not authorized")) {
        throw new Error("Neturi teisės keisti šios užduoties.");
      }
      throw dbError(error);
    }

    revalidateTaskPaths();
  });
}

// Used for the list's done/not-done toggle and the board's drag between
// columns. Same RPC as updateTaskQuickFields, for the same reason.
export async function updateTaskStatus(taskId: string, status: string): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase } = await requireOrgMember();

    const { error } = await supabase.rpc("update_task_quick_fields", {
      p_task_id: taskId,
      p_status: status,
    });

    if (error) {
      if (error.message.includes("Not authorized")) {
        throw new Error(
          "Keisti būseną gali tik užduoties kūrėjas, vykdytojai, savininkas arba administratorius.",
        );
      }
      throw dbError(error);
    }

    revalidateTaskPaths();
  });
}

export async function deleteTask(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase, orgId } = await requireOrgMember();

    const taskId = String(formData.get("task_id") ?? "");
    if (!taskId) return;

    // Google events belong to the row that's about to go — look them up
    // while it still exists.
    const { data: eventRows } = await createAdminClient()
      .from("task_google_events")
      .select("user_id, google_event_id")
      .eq("task_id", taskId);

    const { data: deletedRows, error } = await supabase
      .from("tasks")
      .delete()
      .eq("id", taskId)
      .select("id");

    if (error) throw dbError(error);
    if (!deletedRows || deletedRows.length === 0) {
      throw new Error("Neturi teisės ištrinti šios užduoties.");
    }

    scheduleDeletedTaskCleanup(
      (eventRows ?? []).map((row) => ({
        user_id: row.user_id as string,
        google_event_id: row.google_event_id as string,
      })),
      [`${orgId}/${taskId}`],
    );

    revalidateTaskPaths();
  });
}

// Fetched on demand when the edit modal opens for a task. Storage policies
// only return files of tasks this user can see.
export async function listTaskAttachments(taskId: string) {
  if (!UUID_RE.test(taskId)) return [];
  const { supabase, orgId } = await requireOrgMember();
  return getTaskAttachments(supabase, orgId, taskId);
}

export async function deleteTaskAttachment(formData: FormData): Promise<ActionResult> {
  return toActionResult(async () => {
    const { supabase, orgId } = await requireOrgMember();

    const path = String(formData.get("path") ?? "");
    const segments = path.split("/");
    if (segments.length !== 3 || segments[0] !== orgId || !UUID_RE.test(segments[1])) {
      throw new Error("Neteisingas failo kelias.");
    }

    const { data, error } = await supabase.storage.from("task-attachments").remove([path]);
    if (error) throw dbError(error);
    if (!data || data.length === 0) {
      throw new Error("Failą ištrinti gali tik užduoties kūrėjas, vykdytojai, savininkas arba administratorius.");
    }

    revalidateTaskPaths();
  });
}
