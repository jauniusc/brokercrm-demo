// Document slots for a listing, in two groups: the papers almost every
// object needs (shown beside the photos) and the ones that only come up on
// certain objects (shown underneath, out of the way).
//
// Storage path convention is <org_id>/<listing_id>/<category>/<file> — every
// upload is kept, so a slot holds as many files and versions as it needs.

export type DocumentCategory = { value: string; label: string };

export const DOCUMENT_CATEGORIES: DocumentCategory[] = [
  { value: "rc_israsas", label: "RC išrašas" },
  { value: "tarpininkavimo_sutartis", label: "Tarpininkavimo sutartis" },
  { value: "preliminarioji_sutartis", label: "Preliminarioji sutartis" },
  { value: "kadastrine_byla", label: "Kadastrinė byla" },
  { value: "nuosavybes_igijimas", label: "Nuosavybės įgijimo dokumentas" },
  { value: "hipoteka", label: "Informacija apie hipoteką" },
  { value: "skaitliukai", label: "Skaitliukų parodymai" },
  { value: "apziuros_anketa", label: "Apžiūros anketa" },
  { value: "sklypo_planas", label: "Sklypo planas" },
  { value: "patalpos_planas", label: "Patalpos planas" },
  { value: "saskaita_faktura", label: "Sąskaita faktūra" },
];

// The long tail: needed now and then, so it sits in its own list at the
// bottom of the object instead of padding out the main one.
export const EXTRA_DOCUMENT_CATEGORIES: DocumentCategory[] = [
  { value: "projekto_planas", label: "Projekto planas" },
  { value: "melioracijos_planai", label: "Melioracijos planai" },
  { value: "apribojimu_planas", label: "Apribojimų planas" },
  { value: "elektros_tinklu_planai", label: "Elektros tinklų planai" },
  { value: "topografines_nuotraukos", label: "Topografinės nuotraukos" },
  { value: "servitutas", label: "Servitutas" },
  { value: "dujotekio_planas", label: "Dujotekio planas" },
  { value: "statybos_leidimas", label: "Statybos leidimas" },
  { value: "statybos_planas", label: "Statybos planas" },
  { value: "kiti_dokumentai", label: "Kiti dokumentai" },
];

// Slots that were dropped from the lists above. Nothing new goes here, but
// an object that already has such a file keeps showing it — removing a slot
// must not hide a document somebody uploaded.
export const LEGACY_DOCUMENT_CATEGORIES: DocumentCategory[] = [
  { value: "melioracija", label: "Melioracijos dokumentai" },
  { value: "leidimai", label: "Leidimai" },
  { value: "prasymai", label: "Prašymai" },
  { value: "patalpu_projektas", label: "Patalpų projektas" },
];

export const ALL_DOCUMENT_CATEGORIES: DocumentCategory[] = [
  ...DOCUMENT_CATEGORIES,
  ...EXTRA_DOCUMENT_CATEGORIES,
  ...LEGACY_DOCUMENT_CATEGORIES,
];

export const DOCUMENT_LABELS: Record<string, string> = Object.fromEntries(
  ALL_DOCUMENT_CATEGORIES.map((c) => [c.value, c.label]),
);

export type ListingDocument = {
  category: string;
  path: string;
  fileName: string;
  url: string | null;
  updatedAt: string | null;
};

/** A Google Drive link kept in a document slot instead of a file. */
export type DocumentLink = {
  id: string;
  category: string;
  url: string;
  label: string | null;
  createdAt: string;
};
