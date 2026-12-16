// Demo mode: a public showcase deployment with fake data.
//
// Turned on with NEXT_PUBLIC_DEMO_MODE=true (set it in the demo's Vercel
// project only — never in production). In demo mode:
//   - AI features, e-mail, password changes and Google Calendar are off,
//     so a visitor can't run up API bills, send mail or lock others out;
//   - the login page offers one-click sign-in as each role;
//   - a banner says the data is fake and is reset regularly
//     (scripts/demo-reset.mjs, run by .github/workflows/demo-reset.yml).

export const DEMO_MODE = process.env.NEXT_PUBLIC_DEMO_MODE === "true";

// Shown on the login page on purpose: anyone may sign in to the demo.
export const DEMO_PASSWORD = process.env.NEXT_PUBLIC_DEMO_PASSWORD ?? "";

export const DEMO_ACCOUNTS = [
  {
    email: "savininkas@demo.example.com",
    name: "Ona Petraitienė",
    role: "owner",
    label: "Savininkas",
    description: "Mato viską agentūroje",
  },
  {
    email: "administratorius@demo.example.com",
    name: "Tomas Kazlauskas",
    role: "admin",
    label: "Administratorius",
    description: "Visos užduotys ir sandoriai, ne kitų kontaktai",
  },
  {
    email: "brokeris@demo.example.com",
    name: "Lukas Jankauskas",
    role: "agent",
    label: "Brokeris",
    description: "Savo kontaktai ir jam pasidalinti",
  },
] as const;

export const DEMO_DISABLED_MESSAGE = "Demo versijoje ši funkcija išjungta.";
export const DEMO_AI_DISABLED_MESSAGE =
  "Demo versijoje DI funkcijos išjungtos. Tikroje sistemoje čia atsakytų DI asistentas.";

/** For AI server actions that return `{ error }`: blocks the call in demo mode. */
export function demoAiBlocked(): { error: string } | null {
  return DEMO_MODE ? { error: DEMO_AI_DISABLED_MESSAGE } : null;
}
