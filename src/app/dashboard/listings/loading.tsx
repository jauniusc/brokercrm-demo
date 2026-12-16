export default function ListingsLoading() {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="space-y-2">
          <div className="h-7 w-40 animate-pulse rounded bg-navy-900/10" />
          <div className="h-4 w-64 animate-pulse rounded bg-navy-900/10" />
        </div>
        <div className="h-10 w-36 animate-pulse rounded-xl bg-navy-900/10" />
      </div>

      <div className="card h-16 animate-pulse p-4" />

      <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
        {Array.from({ length: 8 }).map((_, i) => (
          <div key={i} className="card overflow-hidden">
            <div className="aspect-[4/3] w-full animate-pulse bg-navy-900/10" />
            <div className="space-y-2 p-4">
              <div className="h-4 w-3/4 animate-pulse rounded bg-navy-900/10" />
              <div className="h-3 w-1/2 animate-pulse rounded bg-navy-900/10" />
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
