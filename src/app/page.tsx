export default function Home() {
  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-navy-950">
      <div className="pointer-events-none absolute -top-32 -right-32 h-96 w-96 rounded-full bg-navy-600/30 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -left-24 h-96 w-96 rounded-full bg-navy-700/40 blur-3xl" />

      <div className="relative text-center">
        <div className="mx-auto mb-6 flex h-14 w-14 items-center justify-center rounded-2xl bg-white text-xl font-extrabold text-navy-900 shadow-lg shadow-navy-950/40">
          B
        </div>

        <h1 className="text-4xl font-extrabold tracking-tight text-white sm:text-5xl">
          Broker CRM
        </h1>

        <p className="mx-auto mt-3 max-w-md text-navy-200">
          Skelbimų ir klientų valdymo platforma NT brokeriams.
        </p>

        <a href="/login" className="btn-primary mt-8 bg-white text-navy-900 hover:bg-navy-50">
          Prisijungti
        </a>
      </div>
    </main>
  );
}
