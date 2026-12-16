// Seen by the broker's clients (not signed in), so no links into the CRM.
export default function PublicListingNotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-navy-50 px-4">
      <div className="card w-full max-w-md space-y-3 p-8 text-center">
        <h1 className="text-xl font-extrabold tracking-tight text-navy-950">
          Skelbimas nebepasiekiamas
        </h1>
        <p className="text-sm text-navy-950/60">
          Objektas galėjo būti parduotas, pristabdytas arba nuoroda išjungta. Dėl
          informacijos susisiekite su brokeriu, kuris ja pasidalino.
        </p>
      </div>
    </main>
  );
}
