// property_type and status stay as {value, label} pairs — they're real
// database enums that the app's own logic (branching, filters, badges)
// depends on. Everything below is free text: the listed values are only
// suggestions shown in a dropdown/datalist, and the field stores whatever
// text is chosen or typed, in Lithuanian, directly.

export const LISTING_PROPERTY_TYPES = [
  { value: "apartment", label: "Butas" },
  { value: "house", label: "Namas" },
  { value: "land", label: "Sklypas" },
  { value: "commercial", label: "Patalpos" },
];

export const LISTING_STATUSES = [
  { value: "active", label: "Aktyvus" },
  { value: "paused", label: "Pasyvus" },
  { value: "reserved", label: "Rezervuotas" },
  { value: "sold", label: "Parduotas" },
  { value: "rented", label: "Išnuomotas" },
  { value: "archived", label: "Archyvuotas" },
];

export const DEAL_TYPES = ["Pardavimas", "Nuoma"];

export const APARTMENT_SUBTYPES = ["Butas", "Patalpa", "Buto dalis"];

export const HOUSE_SUBTYPES = [
  "Namas (gyvenamasis)",
  "Namo dalis",
  "Sodo namas",
  "Sublokuotas namas",
  "Sodyba",
  "Kita (nukeliamas, projektas ir kt.)",
];

export const BUILDING_TYPES = [
  "Mūrinis",
  "Blokinis",
  "Monolitinis",
  "Medinis",
  "Karkasinis",
  "Rąstinis",
  "Skydinis",
  "Kita",
];

export const FINISHING_STATUSES = [
  "Įrengtas",
  "Dalinė apdaila",
  "Neįrengtas",
  "Nebaigtas statyti",
  "Pamatai",
  "Kita",
];

export const HEATING_TYPES = [
  "Centrinis",
  "Elektra",
  "Skystu kuru",
  "Centrinis kolektorinis",
  "Geoterminis",
  "Aeroterminis",
  "Dujinis",
  "Kietu kuru",
  "Saulės energija",
  "Kita",
];

export const WINDOW_ORIENTATIONS = [
  "Šiaurė",
  "Pietūs",
  "Rytai",
  "Vakarai",
  "Šiaurės rytai",
  "Šiaurės vakarai",
  "Pietryčiai",
  "Pietvakariai",
];

export const APARTMENT_FEATURES = [
  "Atskiras įėjimas",
  "Aukštos lubos",
  "Butas palėpėje",
  "Butas per kelis aukštus",
  "Tualetas ir vonia atskirai",
  "Nauja kanalizacija",
  "Nauja elektros instaliacija",
  "Uždaras kiemas",
  "Internetas, kabelinė televizija",
  "Virtuvė sujungta su kambariu",
];

export const APARTMENT_EXTRA_ROOMS = [
  "Sandėliukas",
  "Balkonas",
  "Terasa",
  "Rūsys",
  "Pirtis",
  "Vieta automobiliui",
  "Yra palėpė",
  "Drabužinė",
];

export const APARTMENT_AMENITIES = [
  "Kondicionierius",
  "Skalbimo mašina",
  "Su baldais",
  "Šaldytuvas",
  "Šildomos grindys",
  "Virtuvės komplektas",
  "Viryklė",
  "Židinys",
  "Plastikiniai vamzdžiai",
  "Indaplovė",
  "Dušo kabina",
  "Vonia",
  "Rekuperacinė sistema",
];

export const APARTMENT_SECURITY = [
  "Šarvuotos durys",
  "Signalizacija",
  "Kodinė laiptinė",
  "Spyna",
  "Vaizdo kameros",
  "Budintis sargas",
];

export const HOUSE_FEATURES = [
  "Kraštinis sklypas",
  "Greta miško",
  "Asfaltuotas privažiavimas",
  "Elektra",
  "Dujos",
  "Internetas",
  "Yra liftas",
  "Kabelinė televizija",
  "Su pakrante",
];

export const HOUSE_EXTRA_ROOMS = [
  "Baseinas",
  "Garažas",
  "Pirtis",
  "Rūbinė",
  "Rūsys",
  "Ūkiniai pastatai",
  "Terasa",
];

export const HOUSE_AMENITIES = APARTMENT_AMENITIES.filter(
  (a) => a !== "Dušo kabina" && a !== "Vonia",
);

export const HOUSE_SECURITY = [
  "Aptverta teritorija",
  "Budintis sargas",
  "Signalizacija",
  "Šarvuotos durys",
  "Vaizdo kameros",
];

export const WATER_BODIES = ["Ežeras", "Upė", "Tvenkinys", "Jūra"];

export const WATER_SOURCES = [
  "Artezinis gręžinys",
  "Miesto vandentiekis",
  "Šulinys",
  "Vietinis vandentiekis",
  "Kita",
];

export const ROOM_COUNT_SUGGESTIONS = ["1", "2", "3", "4"];

export const ENERGY_CLASSES = [
  "A++",
  "A+",
  "A",
  "B",
  "C",
  "D",
  "E",
  "F",
  "G",
];
