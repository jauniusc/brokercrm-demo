# Demo versijos paleidimas

Demo versija yra **atskira** sistema: atskira GitHub repozitorija, atskiras
Supabase projektas ir atskiras Vercel projektas. Su gamybine sistema ji
nesidalija niekuo: nei duomenų baze, nei raktais.

Demo režime (`NEXT_PUBLIC_DEMO_MODE=true`):

- DI funkcijos, laiškai, slaptažodžio keitimas ir Google Calendar išjungti;
- prisijungimo puslapyje galima prisijungti vienu paspaudimu kaip
  savininkas, administratorius arba brokeris;
- šoniniame meniu rodoma, kad tai demo versija;
- kas naktį duomenys, paskyrų slaptažodžiai ir įkelti failai atstatomi.

## 1. GitHub

1. Sukurk naują **viešą** repozitoriją, pvz. `brokercrm-demo` (be README).
2. Išskleisk archyvą ir jo aplanke paleisk:
   ```bash
   git init
   git add .
   git commit -m "Broker CRM demo edition"
   git branch -M main
   git remote add origin https://github.com/jauniusc/brokercrm-demo.git
   git push -u origin main
   ```

## 2. Supabase (naujas, tuščias projektas)

1. supabase.com → **New project** (nemokamas planas, regionas Frankfurt).
   Duomenų bazės slaptažodį išsisaugok.
2. Viršuje paspausk **Connect** ir nusikopijuok **Session pooler**
   prisijungimo eilutę (`postgresql://postgres.xxxx:[SLAPTAŽODIS]@...`),
   įrašyk savo DB slaptažodį.
3. Projekto aplanke, kompiuteryje:
   ```bash
   npm install
   DATABASE_URL="postgresql://..." npm run demo:migrate
   ```
   Skriptas paleidžia visas migracijas. Ant jau naudojamos duomenų bazės jis
   nepasileis.
4. **Authentication → Sign In / Providers**: išjunk naujų vartotojų
   registraciją („Allow new users to sign up“). Demo paskyras sukurs
   atstatymo skriptas.
5. **Project Settings → API Keys**: nusikopijuok projekto URL, publishable
   raktą ir secret (service role) raktą.

## 3. Pirmas duomenų užpildymas

Sugalvok demo slaptažodį (jis bus rodomas viešai, todėl jokio asmeninio):

```bash
NEXT_PUBLIC_SUPABASE_URL="https://xxxx.supabase.co" \
SUPABASE_SERVICE_ROLE_KEY="..." \
DATABASE_URL="postgresql://..." \
DEMO_PASSWORD="DemoBroker2026!" \
npm run demo:reset
```

Skriptas sukuria 4 demo paskyras, agentūrą su netikrais objektais,
kontaktais, užduotimis ir sandoriais, ir išvalo įkeltus failus. Jei duomenų
bazėje yra kita agentūra, jis sustoja ir nieko nekeičia.

## 4. Vercel

1. vercel.com → **Add New → Project** → pasirink `brokercrm-demo`.
2. **Environment Variables**:

   | Kintamasis | Reikšmė |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | demo projekto URL |
   | `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | demo publishable raktas |
   | `SUPABASE_SERVICE_ROLE_KEY` | demo secret raktas |
   | `NEXT_PUBLIC_DEMO_MODE` | `true` |
   | `NEXT_PUBLIC_DEMO_PASSWORD` | tas pats slaptažodis kaip 3 žingsnyje |
   | `NEXT_PUBLIC_CONTACT_EMAIL` | el. paštas, rodomas privatumo puslapyje |

   **Nedėk** `GEMINI_API_KEY`, `ANTHROPIC_API_KEY`, `RESEND_API_KEY`,
   `GOOGLE_CLIENT_ID`/`SECRET`: demo jų nenaudoja.
3. **Deploy**.

## 5. Naktinis atstatymas

GitHub repozitorijoje: **Settings → Secrets and variables → Actions → New
repository secret**:

- `DEMO_SUPABASE_URL`
- `DEMO_SUPABASE_SERVICE_ROLE_KEY`
- `DEMO_DATABASE_URL`
- `DEMO_PASSWORD`

Tada **Actions → Demo reset → Run workflow** ir patikrink, kad praėjo. Toliau
jis vyks kas naktį ir neleis nemokamam Supabase projektui užmigti.

## 6. Patikra

- Prisijunk kiekviena role ir pažiūrėk, kad brokeris mato mažiau kontaktų
  nei savininkas.
- Viešo objekto nuoroda: `https://<tavo-demo>.vercel.app/l/a0000000-0000-4000-8000-00000000d001`
- Padaryk 3–4 ekrano nuotraukas ir įdėk jas į README, ten pat įrašyk demo
  nuorodą.

## Ką verta žinoti

- Slaptažodžio keitimas išjungtas sąsajoje, bet techniškai prisijungęs
  vartotojas jį galėtų pakeisti per Supabase API. Naktinis atstatymas
  grąžina slaptažodžius, todėl blogiausiu atveju demo neveiks iki ryto.
- Lankytojai gali kurti, keisti ir trinti duomenis bei įkelti nuotraukas.
  Visa tai išvaloma kas naktį.
- Testas `tests/db/demo-seed.test.ts` tikrina, kad demo duomenys įsikelia,
  atstatymas nedubliuoja įrašų ir skriptas atsisako dirbti su ne demo
  duomenų baze.
