// What a client is looking for, as a category rather than a free-text line:
// one of seven kinds of property, each opening its own set of sub-choices.

export type PropertyCategory = {
  value: string;
  icon: string;
  label: string;
  subtypes: string[];
};

export const PROPERTY_CATEGORIES: PropertyCategory[] = [
  {
    value: "gyvenamasis",
    icon: "🏠",
    label: "Gyvenamasis NT",
    subtypes: [
      "Butas",
      "Namas",
      "Kotedžas",
      "Sodyba",
      "Namo dalis",
      "Dvibutis",
      "Loftas",
      "Studija",
    ],
  },
  {
    value: "komercinis",
    icon: "🏢",
    label: "Komercinis NT",
    subtypes: [
      "Biuras",
      "Parduotuvė",
      "Prekybos patalpos",
      "Viešbutis",
      "Kavinė / restoranas",
      "Paslaugų patalpos",
      "Medicinos patalpos",
    ],
  },
  {
    value: "pramoninis",
    icon: "🏭",
    label: "Pramoninis NT",
    subtypes: [
      "Gamykla",
      "Cechas",
      "Sandėlis",
      "Logistikos objektas",
      "Gamybos patalpos",
      "Angaras",
    ],
  },
  {
    value: "sklypai",
    icon: "🌳",
    label: "Žemės sklypai",
    subtypes: [
      "Gyvenamosios paskirties",
      "Komercinės paskirties",
      "Žemės ūkio paskirties",
      "Miškų ūkio paskirties",
      "Pramonės paskirties",
      "Rekreacinės paskirties",
      "Kitos paskirties",
    ],
  },
  {
    value: "vystomas",
    icon: "🏗️",
    label: "Vystomas NT",
    subtypes: [
      "Sklypas su projektu",
      "Statomas objektas",
      "Renovuojamas objektas",
      "Nebaigta statyba",
      "Teritorija vystymui",
    ],
  },
  {
    value: "specialios",
    icon: "🅿️",
    label: "Specialios paskirties NT",
    subtypes: ["Garažas", "Parkingo vieta", "Sandėliukas", "Rūsys", "Boksas"],
  },
  {
    value: "kitas",
    icon: "🏛️",
    label: "Kitas NT",
    subtypes: [
      "Administracinis",
      "Kultūros",
      "Sporto",
      "Gydymo",
      "Mokslo",
      "Religinis",
      "Kitos paskirties",
    ],
  },
];

export const PROPERTY_CATEGORY_BY_VALUE: Record<string, PropertyCategory> = Object.fromEntries(
  PROPERTY_CATEGORIES.map((c) => [c.value, c]),
);

export function categoryLabel(value: string | null | undefined) {
  if (!value) return null;
  const category = PROPERTY_CATEGORY_BY_VALUE[value];
  return category ? `${category.icon} ${category.label}` : value;
}

export const DEAL_TYPES = [
  { value: "pirkimas", label: "PARDAVIMAS" },
  { value: "nuoma", label: "NUOMA" },
] as const;

export const URGENCY_LEVELS = [
  { value: "low", label: "Neskubu", color: "#64748b", bg: "#f1f5f9" },
  { value: "normal", label: "Įprasta", color: "#1b3f7d", bg: "#eaf1fd" },
  { value: "high", label: "Skubu", color: "#7c3d0b", bg: "#fdf0e4" },
  { value: "urgent", label: "Labai skubu", color: "#991b1b", bg: "#fef2f2" },
] as const;

export const URGENCY_BY_VALUE: Record<string, (typeof URGENCY_LEVELS)[number]> = Object.fromEntries(
  URGENCY_LEVELS.map((u) => [u.value, u]),
);

export const REQUIREMENT_STATUSES = [
  { value: "active", label: "Ieško" },
  { value: "found", label: "Rasta" },
  { value: "archived", label: "Archyve" },
] as const;

export const REQUIREMENT_STATUS_LABELS: Record<string, string> = Object.fromEntries(
  REQUIREMENT_STATUSES.map((s) => [s.value, s.label]),
);

export const REQUIREMENT_STATUS_CLASSES: Record<string, string> = {
  active: "bg-navy-50 text-navy-700",
  found: "bg-emerald-100 text-emerald-700",
  archived: "bg-navy-100 text-navy-500",
};

/** Every column the requirement UI reads — kept in one place so the list
 *  page and the requirement's own page can never drift apart. */
export const REQUIREMENT_COLUMNS =
  "id, title, client_id, is_shared, deal_type, property_main, property_subtypes, property_type, " +
  "country, city, district, street, locations, comment, urgency, period_from, period_to, " +
  "area_min, area_max, price_min, price_max, rooms, heating, finishing, building_type, status, " +
  "matched_listing_id, commission_amount, closed_at";

export const MATCH_LISTING_COLUMNS =
  "id, title, deal_type, property_type, price, area_sqm, status, municipality, settlement, " +
  "microdistrict, street, address";

export const COUNTRIES = [
  "Lietuva",
  "Latvija",
  "Estija",
  "Lenkija",
  "Ispanija",
  "Italija",
  "Kroatija",
  "Kipras",
  "Kita",
];
