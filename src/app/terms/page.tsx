// Set NEXT_PUBLIC_CONTACT_EMAIL in the deployment; nothing personal is hard-coded.
const CONTACT_EMAIL = process.env.NEXT_PUBLIC_CONTACT_EMAIL || "kontaktai@example.com";

export const metadata = { title: "Naudojimosi sąlygos" };

export default function TermsPage() {
  return (
    <main className="min-h-screen bg-navy-50 px-4 py-12">
      <div className="mx-auto max-w-2xl space-y-6">
        <div>
          <p className="text-sm font-medium text-navy-950/50">Broker CRM</p>
          <h1 className="mt-1 text-3xl font-extrabold tracking-tight text-navy-950">
            Naudojimo sąlygos
          </h1>
          <p className="mt-1 text-sm text-navy-950/50">
            Paskutinį kartą atnaujinta: 2026-09-03
          </p>
        </div>

        <div className="card space-y-6 p-6 text-sm leading-relaxed text-navy-950/80">
          <section>
            <h2 className="mb-2 text-base font-semibold text-navy-950">
              1. Paslauga
            </h2>
            <p>
              Broker CRM yra nekilnojamojo turto brokerių organizacijoms
              skirta vidinė skelbimų ir klientų valdymo sistema.
              Naudodamiesi sistema, sutinkate su šiomis sąlygomis.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-base font-semibold text-navy-950">
              2. Paskyros
            </h2>
            <p>
              Prieiga prie sistemos suteikiama organizacijos
              administratoriaus kvietimu. Esate atsakingi už savo
              paskyros slaptažodžio saugumą ir už veiksmus, atliktus
              naudojantis jūsų paskyra.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-base font-semibold text-navy-950">
              3. Turinys
            </h2>
            <p>
              Jūs esate atsakingi už duomenų (skelbimų, klientų
              informacijos), kuriuos įvedate į sistemą, tikslumą ir
              teisėtumą. Draudžiama į sistemą įkelti duomenis, kurių
              neturite teisės tvarkyti.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-base font-semibold text-navy-950">
              4. Trečiųjų šalių integracijos
            </h2>
            <p>
              Sistema leidžia savanoriškai prijungti Google Calendar.
              Tokios integracijos naudojimui taip pat taikomos atitinkamos
              trečiosios šalies (Google) sąlygos. Prijungimą bet kada
              galite atšaukti sistemos nustatymuose.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-base font-semibold text-navy-950">
              5. Atsakomybės apribojimas
            </h2>
            <p>
              Sistema teikiama tokia, kokia yra. Nesuteikiame garantijų
              dėl nepertraukiamo veikimo ir neatsakome už netiesioginius
              nuostolius, atsiradusius dėl sistemos naudojimo.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-base font-semibold text-navy-950">
              6. Sąlygų keitimas
            </h2>
            <p>
              Šios sąlygos gali būti atnaujinamos. Apie esminius pakeitimus
              informuosime organizacijos administratorius.
            </p>
          </section>

          <section>
            <h2 className="mb-2 text-base font-semibold text-navy-950">
              7. Kontaktai
            </h2>
            <p>
              Dėl klausimų susisiekite:{" "}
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
