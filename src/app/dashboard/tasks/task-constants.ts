export const TASK_STATUSES = [
  { value: "todo", label: "Neatlikta" },
  { value: "done", label: "Atlikta" },
] as const;

export const TASK_PRIORITIES = [
  { value: "low", label: "Žemas" },
  { value: "medium", label: "Vidutinis" },
  { value: "high", label: "Aukštas" },
] as const;

export const STATUS_LABELS: Record<string, string> = Object.fromEntries(
  TASK_STATUSES.map((s) => [s.value, s.label]),
);

export const PRIORITY_LABELS: Record<string, string> = Object.fromEntries(
  TASK_PRIORITIES.map((p) => [p.value, p.label]),
);

export const STATUS_BADGE_CLASSES: Record<string, string> = {
  todo: "bg-navy-50 text-navy-700",
  done: "bg-green-100 text-green-700",
};

export const PRIORITY_BADGE_CLASSES: Record<string, string> = {
  low: "bg-emerald-100 text-emerald-700",
  medium: "bg-amber-100 text-amber-700",
  high: "bg-red-100 text-red-700",
};

// Solid dot color used where a compact color cue (not a full badge) fits
// better — e.g. next to a task title in a dense table row.
export const PRIORITY_DOT_CLASSES: Record<string, string> = {
  low: "bg-emerald-500",
  medium: "bg-amber-500",
  high: "bg-red-500",
};

// One palette for priority, used by every control that shows or picks it —
// the dropdown, the flag in the list and the badge — so a colour always
// means the same thing.
export const PRIORITY_COLORS: Record<string, { dot: string; text: string; bg: string; border: string }> = {
  low: { dot: "#10b981", text: "#065f46", bg: "#ecfdf5", border: "#a7f3d0" },
  medium: { dot: "#f59e0b", text: "#92400e", bg: "#fffbeb", border: "#fde68a" },
  high: { dot: "#ef4444", text: "#991b1b", bg: "#fef2f2", border: "#fecaca" },
};

// Quick presets for common broker task types — the row of chips at the top
// of the task form, the draggable chips in the calendar, and the colour a
// task is drawn in.
export const TASK_TYPES = [
  { value: "call", label: "Skambutis" },
  { value: "meeting", label: "Susitikimas" },
  { value: "viewing", label: "Apžiūra" },
  { value: "notary", label: "Notaras" },
  { value: "open_house", label: "Atvirų durų diena" },
] as const;

export const TASK_TYPE_LABELS: Record<string, string> = Object.fromEntries(
  TASK_TYPES.map((t) => [t.value, t.label]),
);

export const TASK_TYPE_BADGE_CLASSES: Record<string, string> = {
  meeting: "bg-indigo-100 text-indigo-700",
  call: "bg-teal-100 text-teal-700",
  viewing: "bg-orange-100 text-orange-700",
  notary: "bg-fuchsia-100 text-fuchsia-700",
  open_house: "bg-rose-100 text-rose-700",
};

// How long before the start the reminder fires. Written onto the Google
// Calendar event, so the broker gets the usual popup on their phone.
export const REMINDER_OPTIONS = [
  { value: "", label: "Be priminimo" },
  { value: "0", label: "Kai prasideda" },
  { value: "5", label: "Prieš 5 min." },
  { value: "15", label: "Prieš 15 min." },
  { value: "30", label: "Prieš 30 min." },
  { value: "60", label: "Prieš 1 val." },
  { value: "120", label: "Prieš 2 val." },
  { value: "1440", label: "Prieš 1 dieną" },
] as const;

export const REMINDER_LABELS: Record<string, string> = Object.fromEntries(
  REMINDER_OPTIONS.map((r) => [r.value, r.label]),
);

export type Task = {
  id: string;
  title: string;
  description: string | null;
  start_time: string;
  end_time: string | null;
  created_at: string;
  // Null once the creator's account has been deleted — the task stays.
  created_by: string | null;
  assigned_to: string[] | null;
  assigned_group_id: string | null;
  shared_with: string[] | null;
  status: string;
  priority: string;
  term: string;
  location: string | null;
  reminder_minutes: number | null;
  client_id: string | null;
  listing_id: string | null;
  partner_id: string | null;
  task_type: string | null;
  // Set by the database when the status turns "done", cleared when reopened.
  completed_at: string | null;
};

export type LinkOption = { id: string; label: string };
/** An NT object as the pickers show it: with its cover photo. */
export type ListingOption = LinkOption & { thumbnailUrl?: string | null };
/** A person the task is about — a client or a specialist. */
export type ContactOption = LinkOption & { kind: "client" | "partner"; photoUrl?: string | null };
export type Group = { id: string; name: string; memberIds: string[] };
