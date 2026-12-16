// Shared "how recently was this touched" classification, used to flag
// clients/listings that have gone quiet for a while.
export type ActivityLevel = "hot" | "cold" | "frozen";

const HOT_DAYS = 7;
const COLD_DAYS = 30;

export function activityLevel(lastActivityAt: Date | null): ActivityLevel {
  if (!lastActivityAt) return "frozen";
  const days = (Date.now() - lastActivityAt.getTime()) / (1000 * 60 * 60 * 24);
  if (days <= HOT_DAYS) return "hot";
  if (days <= COLD_DAYS) return "cold";
  return "frozen";
}

export function latestDate(...dates: (string | Date | null | undefined)[]): Date | null {
  const timestamps = dates
    .filter((d): d is string | Date => d != null)
    .map((d) => new Date(d).getTime())
    .filter((t) => !Number.isNaN(t));

  if (timestamps.length === 0) return null;
  return new Date(Math.max(...timestamps));
}
