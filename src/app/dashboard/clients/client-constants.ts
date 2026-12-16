export const CLIENT_TYPES = ["Privatus asmuo", "Įmonė", "Institucija"];

// The built-in groups. An agency can add its own on top of these (see
// public.contact_groups); everything downstream treats both the same.
export const CLIENT_GROUPS = [
  "Ūkininkai",
  "Miškininkai",
  "NT vystytojai",
  "Investuotojai",
  "Verslo / komercinio NT pirkėjai",
  "Specializuoti pirkėjai",
] as const;

// Which classification block a group fills in. Groups without one (e.g.
// "Specializuoti pirkėjai") only carry the contact's own fields.
export const GROUP_CLASSIFICATION_KEY: Record<string, string | undefined> = {
  "Ūkininkai": "ukininkai",
  "Miškininkai": "miskininkai",
  "Gyvenamojo NT supirkėjai": "gyvenamasis",
  "Investuotojai": "investuotojai",
  "Verslo / komercinio NT pirkėjai": "verslo",
};

// Only investors and business buyers track a building size (m²) on top of
// the plot area; the rest have one size dimension (ares).
export const GROUPS_WITH_SQM = new Set(["gyvenamasis", "investuotojai", "verslo"]);

export const LAND_TYPES = ["Ariama", "Pievos", "Nesvarbu"];

export const FOREST_PURPOSES = [
  "Su žeme",
  "Iškirtimui",
  "Biokuras",
  "Rekreacijai",
  "Investicijai",
  "Nesvarbu",
];

export const TREE_SPECIES = [
  "Pušis",
  "Eglė",
  "Beržas",
  "Juodalksnis",
  "Drebulė",
  "Ąžuolas",
  "Uosis",
  "Kitos",
];

export const FOREST_AGES = ["Jaunas", "Brandus", "Nesvarbu"];

export const RESIDENTIAL_PROPERTY_TYPES = [
  "Butas",
  "Namas",
  "Sodyba",
  "Namo dalis",
  "Loftai",
  "Studijos",
  "Kotedžai",
  "Nesvarbu",
];

export const RESIDENTIAL_FINISHING = [
  "Nauja statyba",
  "Įrengtas",
  "Dalinė apdaila",
  "Reikia remonto",
  "Nebaigta statyba",
  "Nesvarbu",
];

export const DEVELOPER_DEVELOPS = [
  "Gyvenamąjį NT",
  "Komercinį NT",
  "Poilsio / rekreacinį",
  "Mišrų projektą",
  "Nesvarbu",
];

export const DEVELOPER_LOOKING_FOR = [
  "Sklypo",
  "Pastato rekonstrukcijai",
  "Esamo NT projekto",
  "Neužbaigto projekto",
  "Didesnio NT projekto / teritorijos",
];

export const DEVELOPER_PROJECT_RESIDENTIAL = [
  "Individualūs namai",
  "Kotedžai",
  "Mišrus gyvenamasis projektas",
  "Loftai",
  "Studijos",
  "Butai",
];

export const DEVELOPER_PROJECT_COMMERCIAL = [
  "Biurai",
  "Prekyba",
  "Sandėliai",
  "Gamyba",
  "Viešbutis / apartamentai",
  "Daugiabučiai",
];

export const INVESTOR_INVEST_IN = [
  "Butai",
  "Namai",
  "Komercinis NT",
  "Sklypai",
  "Žemės ūkio žemė",
  "Miškas",
  "NT projektai",
  "Kita",
  "Nesvarbu",
];

export const INVESTOR_PURPOSE = ["Nuomai", "Perpardavimui"];

export const BUSINESS_DEAL_TYPES = ["Pirkimui", "Nuomai"];

export const BUSINESS_OBJECT_TYPES = ["Sklypas", "Patalpos", "Patalpų dalis"];

export const BUSINESS_NEEDED_FOR = [
  "Prekybai",
  "Biurui",
  "Sandėliavimui",
  "Gamybai",
  "Paslaugoms",
];

// Lithuanian cities and towns, for the "Miestas" suggestions — typing a
// letter narrows the list the browser shows.
export const LITHUANIAN_CITIES = [
  "Vilnius", "Kaunas", "Klaipėda", "Šiauliai", "Panevėžys", "Alytus", "Marijampolė",
  "Mažeikiai", "Jonava", "Utena", "Kėdainiai", "Telšiai", "Tauragė", "Ukmergė",
  "Visaginas", "Plungė", "Kretinga", "Palanga", "Šilutė", "Radviliškis", "Druskininkai",
  "Rokiškis", "Biržai", "Elektrėnai", "Kuršėnai", "Garliava", "Jurbarkas", "Vilkaviškis",
  "Raseiniai", "Anykščiai", "Lentvaris", "Grigiškės", "Naujoji Akmenė", "Prienai",
  "Joniškis", "Kelmė", "Varėna", "Kaišiadorys", "Pasvalys", "Kupiškis", "Zarasai",
  "Skuodas", "Kazlų Rūda", "Šalčininkai", "Širvintos", "Molėtai", "Šakiai", "Ignalina",
  "Švenčionys", "Pakruojis", "Trakai", "Rietavas", "Nida", "Neringa", "Birštonas",
  "Lazdijai", "Kalvarija", "Pabradė", "Eišiškės", "Gargždai", "Šilalė", "Venta",
] as const;
