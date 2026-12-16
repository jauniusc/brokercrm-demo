// Set NEXT_PUBLIC_CONTACT_EMAIL in the deployment; nothing personal is hard-coded.
const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "kontaktai@example.com";

export const metadata = { title: "Privatumo politika" };

export default function PrivacyPage() {
  return (
    <main className="min-h-screen bg-navy-50 px-4 py-12">
      <div className="mx-auto max-w-2xl space-y-6">
        <div>
          <p className="text-sm font-medium text-navy-950/50">Broker CRM</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-navy-950">
            Privatumo politika
          </h1>
          <p className="mt-1 text-sm text-navy-950/50">
            Paskutinį kartą atnaujinta: 2026-10-05
          </p>
        </div>

        <div className="card space-y-6 p-6 text-sm leading-relaxed text-navy-950/80">
          <section>
            <h2 className="mb-2 text-base font-semibold text-navy-950">
              1. Kas mes esame
            </h2>
            <p>
              Broker CRM yra nekilnojamojo turto brokerių organizacijų
              vidinė klientų ir skelbimų valdymo sistema. Šis puslapis
              paaiškina, kokius duomenis renkame ir kaip juos naudojame.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-base font-semibold text-navy-950">
              2. Kokius duomenis renkame
            </h2>
            <ul className="list-disc space-y-1 pl-5">
              <li>
                Paskyros duomenys: el. paštas, priklausymas organizacijai,
                rolė.
              </li>
              <li>
                NT skelbimų duomenys, kuriuos brokeriai patys įveda
                (adresas, kaina, nuotraukos ir kt.).
              </li>
              <li>
                Klientų kontaktiniai duomenys, kuriuos brokeriai patys
                įveda sistemoje.
              </li>
              <li>
                Veiksmų žurnalas: kas ir kada sukūrė, pakeitė ar ištrynė
                įrašą sistemoje.
              </li>
              <li>
                Jei savanoriškai prijungiate Google Calendar — prieigą prie
                savo kalendoriaus įvykių: sistema jūsų kalendoriuje sukuria,
                atnaujina bei ištrina įvykius, atitinkančius jūsų sukurtas
                ar jums priskirtas CRM užduotis.
              </li>
            </ul>
          </section>

          <section>
            <h2 className="mb-2 text-base font-semibold text-navy-950">
              3. Google vartotojo duomenų naudojimas
            </h2>
            <p>
              Broker CRM naudojimasis ir informacijos, gautos iš Google
              API, perdavimas kitoms programoms atitinka{" "}
              <a
                href="https://developers.google.com/terms/api-services-user-data-policy"
                target="_blank"
                rel="noreferrer"
                className="text-navy-900 underline"
              >
                Google API Services User Data Policy
              </a>{" "}
              reikalavimus, įskaitant Limited Use nuostatas. Google Calendar
              prieiga naudojama tik vienam tikslui: prisijungusio vartotojo
              kalendoriuje sukurti, atnaujinti ar ištrinti įvykius,
              atitinkančius jo sukurtas ar jam priskirtas CRM užduotis. Prieigos raktai
              saugomi atskirai ir nepasiekiami kitiems organizacijos nariams;
              duomenys nėra perduodami trečiosioms šalims, nenaudojami
              reklamai ir nesaugomi ilgiau, nei būtina šioms funkcijoms.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-base font-semibold text-navy-950">
              4. Kaip naudojame duomenis
            </h2>
            <p>
              Duomenys naudojami tik pačios sistemos funkcionalumui
              užtikrinti — organizacijų, skelbimų ir klientų valdymui.
              Neparduodame ir nenuomojame vartotojų duomenų trečiosioms
              šalims.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-base font-semibold text-navy-950">
              5. Dirbtinis intelektas
            </h2>
            <p>
              Kai vartotojas pats pasinaudoja AI funkcija (skelbimo ar
              kontakto užpildymas, užduoties ar poreikio kūrimas iš teksto,
              lankstinukas), jo įvestas tekstas, pasirinktas failas ir su
              užklausa susiję sistemos duomenys siunčiami Google Gemini
              paslaugai atsakymui sugeneruoti. AI asistento pokalbis ir
              asistento rasti sistemos duomenys siunčiami Anthropic Claude
              paslaugai. Be vartotojo veiksmo duomenys AI paslaugai
              neperduodami.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-base font-semibold text-navy-950">
              6. Paslaugų teikėjai
            </h2>
            <p className="mb-2">
              Sistemai veikti naudojamos šios trečiųjų šalių paslaugos:
            </p>
            <ul className="list-disc space-y-1 pl-5">
              <li>Supabase — duomenų bazė, failų saugykla ir prisijungimas;</li>
              <li>Vercel — sistemos talpinimas;</li>
              <li>Google — Calendar sinchronizacija (jei prijungta) ir Gemini AI funkcijos;</li>
              <li>Anthropic — Claude AI asistentas;</li>
              <li>Resend — sisteminiai laiškai (kvietimai, slaptažodžio atkūrimas);</li>
              <li>OpenStreetMap (Nominatim) — adresų paieška ir žemėlapiai.</li>
            </ul>
          </section>

          <section>
            <h2 className="mb-2 text-base font-semibold text-navy-950">
              7. Duomenų saugojimas ir saugumas
            </h2>
            <p>
              Duomenys saugomi Supabase infrastruktūroje su prieigos
              kontrole. Slaptažodžiai
              saugomi užšifruoti. Prieiga prie organizacijos duomenų
              suteikiama tik tos organizacijos nariams arba jiems
              aiškiai pasidalinus informacija su kolegomis sistemoje.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-base font-semibold text-navy-950">
              8. Jūsų teisės
            </h2>
            <p>
              Galite bet kada paprašyti ištrinti savo paskyrą, atjungti
              Google Calendar prieigą (Nustatymai → Google Calendar →
              Atjungti), arba paprašyti savo duomenų išrašo, susisiekę su
              organizacijos administratoriumi arba mumis žemiau nurodytu
              el. paštu.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-base font-semibold text-navy-950">
              9. Kontaktai
            </h2>
            <p>
              Dėl klausimų, susijusių su privatumu, susisiekite:{" "}
              <a
                href={`mailto:${CONTACT_EMAIL}`}
                className="text-navy-900 underline"
              >
                {CONTACT_EMAIL}
              </a>
            </p>
          </section>
        </div>
      </div>
    </main>
  );
}
