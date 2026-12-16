export const COUNTRIES = [
  { value: "Lietuva", label: "Lietuva" },
  { value: "Latvija", label: "Latvija" },
  { value: "Estija", label: "Estija" },
  { value: "Lenkija", label: "Lenkija" },
  { value: "Kita", label: "Kita" },
];

// Lithuania's 60 municipalities (savivaldybės).
export const MUNICIPALITIES = [
  "Akmenės r. sav.",
  "Alytaus m. sav.",
  "Alytaus r. sav.",
  "Anykščių r. sav.",
  "Birštono sav.",
  "Biržų r. sav.",
  "Druskininkų sav.",
  "Elektrėnų sav.",
  "Ignalinos r. sav.",
  "Jonavos r. sav.",
  "Joniškio r. sav.",
  "Jurbarko r. sav.",
  "Kaišiadorių r. sav.",
  "Kalvarijos sav.",
  "Kauno m. sav.",
  "Kauno r. sav.",
  "Kazlų Rūdos sav.",
  "Kėdainių r. sav.",
  "Kelmės r. sav.",
  "Klaipėdos m. sav.",
  "Klaipėdos r. sav.",
  "Kretingos r. sav.",
  "Kupiškio r. sav.",
  "Lazdijų r. sav.",
  "Marijampolės sav.",
  "Mažeikių r. sav.",
  "Molėtų r. sav.",
  "Neringos sav.",
  "Pagėgių sav.",
  "Pakruojo r. sav.",
  "Palangos m. sav.",
  "Panevėžio m. sav.",
  "Panevėžio r. sav.",
  "Pasvalio r. sav.",
  "Plungės r. sav.",
  "Prienų r. sav.",
  "Radviliškio r. sav.",
  "Raseinių r. sav.",
  "Rietavo sav.",
  "Rokiškio r. sav.",
  "Skuodo r. sav.",
  "Šakių r. sav.",
  "Šalčininkų r. sav.",
  "Šiaulių m. sav.",
  "Šiaulių r. sav.",
  "Šilalės r. sav.",
  "Šilutės r. sav.",
  "Širvintų r. sav.",
  "Švenčionių r. sav.",
  "Tauragės r. sav.",
  "Telšių r. sav.",
  "Trakų r. sav.",
  "Ukmergės r. sav.",
  "Utenos r. sav.",
  "Varėnos r. sav.",
  "Vilkaviškio r. sav.",
  "Vilniaus m. sav.",
  "Vilniaus r. sav.",
  "Visagino sav.",
  "Zarasų r. sav.",
].map((name) => ({ value: name, label: name }));

// OpenStreetMap returns official long-form names ("Vilniaus miesto
// savivaldybė", "Biržų rajono savivaldybė"), not the abbreviated forms used
// in MUNICIPALITIES ("Vilniaus m. sav.", "Biržų r. sav."). Bridge the two so
// address search can actually select a matching option.
export function matchMunicipality(rawName: string | null | undefined): string {
  if (!rawName) return "";

  const normalized = rawName
    .replace(/miesto savivaldybė$/i, "m. sav.")
    .replace(/rajono savivaldybė$/i, "r. sav.")
    .replace(/savivaldybė$/i, "sav.")
    .trim()
    .toLowerCase();

  const match = MUNICIPALITIES.find((m) => m.value.toLowerCase() === normalized);
  return match?.value ?? "";
}
