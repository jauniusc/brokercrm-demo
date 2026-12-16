// Specialist types for the partner/recommendations directory, as given.
export const PARTNER_CATEGORIES = [
  "NT vertintojas",
  "Kadastrinių matavimų specialistas",
  "Geodezininkas",
  "Energinio naudingumo sertifikavimo ekspertas",
  "Architektas",
  "NT teisininkas",
  "Notaras",
  "Būsto paskolų brokeris",
  "Draudimo brokeris",
  "Būsto techninės būklės vertintojas",
  "NT fotografas",
  "Dronų operatorius",
  "NT videografas",
  "Home staging specialistas",
  "Interjero dizaineris",
  "Turto administratorius",
  "NT investicijų konsultantas",
  "Mokesčių konsultantas",
] as const;

// The 8 service categories a listing may need work done in, each with its
// own checklist of concrete items — shown on the listing page so a broker
// can track progress and hand each item off to a partner from the
// directory.
export const SERVICE_CATEGORIES = [
  {
    category: "Dokumentai",
    items: [
      "Nuosavybės dokumentų patikra",
      "Dokumentų paruošimas",
      "Kadastro duomenų tvarkymas",
      "Registracijos darbai",
    ],
  },
  {
    category: "Matavimai",
    items: [
      "Kadastriniai matavimai",
      "Geodeziniai matavimai",
      "Topografinė nuotrauka",
      "Kadastro bylos parengimas",
    ],
  },
  {
    category: "Energinis naudingumas",
    items: ["Energinio naudingumo sertifikatas (ENS)", "Energinio naudingumo klasės nustatymas"],
  },
  {
    category: "Projektavimas",
    items: [
      "Patalpų perplanavimas",
      "Paskirties keitimas",
      "Rekonstravimo projektai",
      "Projektiniai pasiūlymai",
    ],
  },
  {
    category: "Turto vertinimas",
    items: ["NT rinkos vertės nustatymas", "Turto vertinimo ataskaita", "Investicinio turto vertinimas"],
  },
  {
    category: "Teisinės ir notarinės paslaugos",
    items: [
      "NT dokumentų ir sutarčių patikra",
      "Pirkimo–pardavimo sutartys",
      "NT sandorių tvirtinimas",
      "Įgaliojimai ir paveldėjimo dokumentai",
    ],
  },
  {
    category: "Finansavimas ir draudimas",
    items: ["Būsto paskolos", "Finansavimo pasiūlymų palyginimas", "Dokumentai bankui", "Turto ir būsto draudimas"],
  },
  {
    category: "NT patikra ir pristatymas",
    items: [
      "Būsto techninė patikra",
      "Defektų nustatymas",
      "NT fotografija",
      "Fotografija dronu",
      "NT video",
      "Virtualus turas",
    ],
  },
] as const;
