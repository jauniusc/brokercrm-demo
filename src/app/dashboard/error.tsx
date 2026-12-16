"use client";

import Link from "next/link";
import { useEffect } from "react";

// Shown in place of a dashboard page when rendering it throws (a database
// hiccup, a dropped connection). The sidebar stays, so the broker can try
// again or move on instead of landing on a blank framework error screen.
export default function DashboardError({
  error,
  retry,
}: {
  error: Error & { digest?: string };
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <div className="flex justify-center py-12">
      <div className="card w-full max-w-md space-y-3 p-8 text-center">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-50 text-red-600">
          <svg viewBox="0 0 24 24" fill="none" strokeWidth={2} stroke="currentColor" className="h-6 w-6" aria-hidden="true">
            <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v4m0 4h.01M10.29 3.86 1.82 18a1 1 0 0 0 .86 1.5h18.64a1 1 0 0 0 .86-1.5L13.71 3.86a1 1 0 0 0-1.72 0Z" />
          </svg>
        </div>
        <h1 className="text-xl font-extrabold tracking-tight text-navy-950">Kažkas nepavyko</h1>
        <p className="text-sm text-navy-950/60">
          Nepavyko įkelti šio puslapio. Dažniausiai padeda pabandyti dar kartą po kelių sekundžių.
        </p>
        {error.digest && (
          <p className="font-mono text-[11px] text-navy-950/35">Klaidos kodas: {error.digest}</p>
        )}
        <div className="flex flex-wrap justify-center gap-2 pt-2">
          <button type="button" onClick={() => retry()} className="btn-primary">
            Bandyti dar kartą
          </button>
          <Link href="/dashboard" className="btn-secondary">
            Į pagrindinį
          </Link>
        </div>
      </div>
    </div>
  );
}
