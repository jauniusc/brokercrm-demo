// Notion Calendar's look, in one place: a quiet white surface, hairline
// rules, and events drawn as soft tinted blocks in the colour of their
// calendar. Deliberately plain hex rather than the app's navy palette —
// the calendar is its own surface, the way it is in Notion.

export type EventColor = {
  /** Block background. */
  bg: string;
  /** 1px block border, a shade of the same hue. */
  border: string;
  /** Title and time inside the block. */
  text: string;
  /** The solid dot used in the month view and in the sidebar. */
  dot: string;
};

export const EVENT_COLORS: Record<string, EventColor> = {
  blue: { bg: "#dbe8fd", border: "#93b8f5", text: "#14336b", dot: "#2563eb" },
  green: { bg: "#d6f3e2", border: "#86d7ab", text: "#0f4429", dot: "#15a34a" },
  orange: { bg: "#fde5cf", border: "#f5bd85", text: "#7a3a09", dot: "#ea7c1d" },
  purple: { bg: "#eee0fb", border: "#cba7ee", text: "#4c1d7a", dot: "#9333ea" },
  pink: { bg: "#fcdfeb", border: "#f5aac9", text: "#7a1338", dot: "#db2777" },
  teal: { bg: "#d5eeee", border: "#89cfcf", text: "#0f4441", dot: "#0d9488" },
  gray: { bg: "#e6e8ec", border: "#c2c7d0", text: "#1f2937", dot: "#6b7280" },
};

/** A calendar (person or group) always gets the same colour. */
export const CALENDAR_COLOR_ORDER = ["blue", "green", "orange", "purple", "pink", "teal", "gray"];

export function calendarColor(key: string): EventColor {
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return EVENT_COLORS[CALENDAR_COLOR_ORDER[hash % CALENDAR_COLOR_ORDER.length]];
}

/** Task types keep their own fixed colours, so a viewing always reads orange. */
export const TASK_TYPE_COLOR: Record<string, EventColor> = {
  meeting: EVENT_COLORS.blue,
  call: EVENT_COLORS.green,
  viewing: EVENT_COLORS.orange,
  notary: EVENT_COLORS.purple,
  open_house: EVENT_COLORS.pink,
};

export const DEFAULT_EVENT_COLOR = EVENT_COLORS.gray;

export function eventColor(taskType: string | null | undefined): EventColor {
  return (taskType && TASK_TYPE_COLOR[taskType]) || DEFAULT_EVENT_COLOR;
}

// Grid geometry. One hour is 48px, the same ballpark as Notion's, and the
// grid snaps to quarter hours while dragging.
export const HOUR_HEIGHT = 48;
export const SNAP_MINUTES = 15;
export const MINUTES_PER_DAY = 24 * 60;
export const GUTTER_WIDTH = 60;
export const DAY_HEADER_HEIGHT = 56;
export const ALL_DAY_MIN_HEIGHT = 30;
/** Where the week opens, and the smallest block that still shows its title. */
export const FIRST_VISIBLE_HOUR = 7;
export const COMPACT_BLOCK_HEIGHT = 34;

/** Hairlines, borrowed from Notion's very light rules. */
export const LINE = "rgba(15, 23, 42, 0.07)";
export const LINE_STRONG = "rgba(15, 23, 42, 0.12)";
export const NOW_COLOR = "#e03e3e";
