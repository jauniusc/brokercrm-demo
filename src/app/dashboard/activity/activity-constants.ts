// Shared vocabulary for the activity log — used both by the dashboard card
// and by the full "Veiksmų žurnalas" page.

export type ActivityAction = "create" | "update" | "delete";

export type ActivityEntry = {
  id: string;
  action: ActivityAction;
  entityType: string;
  entityId: string | null;
  label: string | null;
  changedFields: string[] | null;
  actorId: string | null;
  at: string;
};

export type ActivityGroup = "listing" | "contact" | "task" | "other";

// Verbs read as "<vardas> sukūrė užduotį «...»", so entity names are in the
// accusative.
export const ACTION_VERBS: Record<ActivityAction, string> = {
  create: "sukūrė",
  update: "pakeitė",
  delete: "ištrynė",
};

export const ACTION_BADGE_CLASSES: Record<ActivityAction, string> = {
  create: "bg-emerald-100 text-emerald-700",
  update: "bg-amber-100 text-amber-700",
  delete: "bg-red-100 text-red-700",
};

export const ACTION_FILTERS: { value: ActivityAction; label: string }[] = [
  { value: "create", label: "Sukurta" },
  { value: "update", label: "Pakeista" },
  { value: "delete", label: "Ištrinta" },
];

type EntityMeta = {
  icon: string;
  /** Accusative — follows the verb. */
  name: string;
  /** Nominative plural — used in the entity filter. */
  plural: string;
  group: ActivityGroup;
  href?: (id: string) => string;
};

export const ENTITY_META: Record<string, EntityMeta> = {
  listing: {
    icon: "🏠",
    name: "NT objektą",
    plural: "NT objektai",
    group: "listing",
    href: (id) => `/dashboard/listings/${id}`,
  },
  client: {
    icon: "👤",
    name: "klientą",
    plural: "Klientai",
    group: "contact",
    href: (id) => `/dashboard/clients/${id}`,
  },
  task: {
    icon: "📝",
    name: "užduotį",
    plural: "Užduotys",
    group: "task",
    href: (id) => `/dashboard/tasks/${id}`,
  },
  deal: { icon: "💶", name: "sandorį", plural: "Sandoriai", group: "other", href: () => "/dashboard/deals" },
  requirement: {
    icon: "🔎",
    name: "kliento poreikį",
    plural: "Klientų poreikiai",
    group: "other",
    href: () => "/dashboard/buyer-requirements",
  },
  comment: { icon: "💬", name: "komentarą", plural: "Komentarai", group: "other" },
  partner: {
    icon: "🛠️",
    name: "specialistą",
    plural: "Partneriai",
    group: "contact",
    href: () => "/dashboard/partners",
  },
  partner_review: {
    icon: "⭐",
    name: "specialisto atsiliepimą",
    plural: "Partnerių atsiliepimai",
    group: "contact",
    href: () => "/dashboard/partners",
  },
  group: { icon: "👥", name: "grupę", plural: "Grupės", group: "other", href: () => "/dashboard/groups" },
  municipality_contact: {
    icon: "🏛️",
    name: "savivaldybės kontaktą",
    plural: "Savivaldybių kontaktai",
    group: "other",
    href: () => "/dashboard/documents",
  },
  request_template: {
    icon: "📄",
    name: "prašymo šabloną",
    plural: "Prašymų šablonai",
    group: "other",
    href: () => "/dashboard/documents",
  },
  profile: { icon: "🪪", name: "profilį", plural: "Profiliai", group: "other" },
};

const FALLBACK_META: EntityMeta = { icon: "•", name: "įrašą", plural: "Kita", group: "other" };

export function entityMeta(entityType: string): EntityMeta {
  return ENTITY_META[entityType] ?? FALLBACK_META;
}

// A deleted record has nothing left to open.
export function entityHref(entry: ActivityEntry): string | null {
  if (entry.action === "delete" || !entry.entityId) return null;
  return entityMeta(entry.entityType).href?.(entry.entityId) ?? null;
}

// Column names as a broker would say them. Anything missing falls back to the
// raw column name, which is still more use than nothing.
export const FIELD_LABELS: Record<string, string> = {
  title: "pavadinimą",
  name: "pavadinimą",
  description: "aprašymą",
  notes: "pastabas",
  status: "būseną",
  priority: "prioritetą",
  term: "terminą",
  start_time: "pradžios laiką",
  end_time: "pabaigos laiką",
  task_type: "tipą",
  tags: "žymas",
  assigned_to: "vykdytojus",
  assigned_group_id: "vykdytojų grupę",
  shared_with: "dalinimąsi",
  parent_task_id: "pagrindinę užduotį",
  client_id: "klientą",
  listing_id: "NT objektą",
  partner_id: "specialistą",
  price: "kainą",
  address: "adresą",
  city: "miestą",
  municipality: "savivaldybę",
  area: "plotą",
  rooms: "kambarių skaičių",
  floor: "aukštą",
  first_name: "vardą",
  last_name: "pavardę",
  company_name: "įmonę",
  full_name: "vardą",
  phone: "telefoną",
  email: "el. paštą",
  birthday: "gimtadienį",
  category: "kategoriją",
  rating: "įvertinimą",
  comment: "komentarą",
  body: "tekstą",
  role: "rolę",
  org_id: "organizaciją",
  avatar_url: "nuotrauką",
  deal_date: "sandorio datą",
  cover_image_path: "viršelio nuotrauką",
  created_by: "kūrėją",
  shared_with_ids: "dalinimąsi",
};

export function fieldLabel(field: string) {
  return FIELD_LABELS[field] ?? field;
}

/** "pakeitė būseną, terminą ir dar 2 laukus" */
export function changeSummary(fields: string[] | null, max = 3) {
  if (!fields || fields.length === 0) return null;
  const shown = fields.slice(0, max).map(fieldLabel);
  const extra = fields.length - shown.length;
  const list = shown.join(", ");
  return extra > 0 ? `${list} ir dar ${extra} lauk${extra === 1 ? "ą" : "us"}` : list;
}

export const ACTIVITY_GROUP_TABS: { key: "all" | ActivityGroup; label: string }[] = [
  { key: "all", label: "Visi" },
  { key: "listing", label: "NT objektai" },
  { key: "contact", label: "Kontaktai" },
  { key: "task", label: "Užduotys" },
  { key: "other", label: "Kita" },
];
