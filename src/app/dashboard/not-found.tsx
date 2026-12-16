import Link from "next/link";

// A client, listing or task that doesn't exist — or that this person isn't
// allowed to see (the database hides those rows, so both look the same).
export default function DashboardNotFound() {
  return (
    <div className="flex justify-center py-12">
      <div className="card w-full max-w-md space-y-3 p-8 text-center">
        <p className="text-4xl font-extrabold text-navy-950/15">404</p>
        <h1 className="text-xl font-extrabold tracking-tight text-navy-950">Įrašas nerastas</h1>
        <p className="text-sm text-navy-950/60">
          Jis galėjo būti ištrintas, arba tu neturi teisės jo matyti. Jei tai kolegos
          klientas, paprašyk juo pasidalinti.
        </p>
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          <Link href="/dashboard" className="btn-primary">
            Į pagrindinį
          </Link>
          <Link href="/dashboard/clients" className="btn-secondary">
            Klientai
          </Link>
          <Link href="/dashboard/tasks" className="btn-secondary">
            Užduotys
          </Link>
        </div>
      </div>
    </div>
  );
}
