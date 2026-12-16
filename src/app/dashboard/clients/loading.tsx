export default function ClientsLoading() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <div className="h-7 w-32 animate-pulse rounded bg-navy-900/10" />
          <div className="h-4 w-56 animate-pulse rounded bg-navy-900/10" />
        </div>
        <div className="h-10 w-36 animate-pulse rounded-xl bg-navy-900/10" />
      </div>

      <div className="card h-16 animate-pulse p-4" />

      <div className="card divide-y divide-navy-900/[0.06]">
        {Array.from({ length: 6 }).map((_, i) => (
          <div key={i} className="flex items-center justify-between gap-4 p-4">
            <div className="space-y-2">
              <div className="h-4 w-40 animate-pulse rounded bg-navy-900/10" />
              <div className="h-3 w-28 animate-pulse rounded bg-navy-900/10" />
            </div>
            <div className="h-5 w-16 animate-pulse rounded-full bg-navy-900/10" />
          </div>
        ))}
      </div>
    </div>
  );
}
