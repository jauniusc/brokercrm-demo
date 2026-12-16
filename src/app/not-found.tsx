import Link from "next/link";

// Any address that doesn't exist in the app.
export default function NotFound() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-navy-50 px-4">
      <div className="card w-full max-w-md space-y-3 p-8 text-center">
        <p className="text-4xl font-extrabold text-navy-950/15">404</p>
        <h1 className="text-xl font-extrabold tracking-tight text-navy-950">Puslapis nerastas</h1>
        <p className="text-sm text-navy-950/60">
          Nuoroda neteisinga arba puslapis buvo pašalintas.
        </p>
        <div className="pt-2">
          <Link href="/dashboard" className="btn-primary">
            Į pradžią
          </Link>
        </div>
      </div>
    </main>
  );
}
