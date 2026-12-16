// Phone numbers are typed every which way — "8 612 34567", "+370 612 34567",
// "861234567" — which made the same number look like three different ones
// to search and duplicate checks. They are stored in one form instead:
// "+37061234567" for Lithuanian numbers, "+<digits>" for other international
// ones. Anything that doesn't look like a phone number is kept as typed.
// The SQL twin is public.normalize_phone (20261009000000 migration).
export function normalizePhone(raw: string | null | undefined): string | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;

  const digits = trimmed.replace(/\D/g, "");
  if (!digits) return trimmed;

  if (trimmed.startsWith("+")) return `+${digits}`;
  if (digits.startsWith("00")) return `+${digits.slice(2)}`;
  if (digits.startsWith("370") && digits.length === 11) return `+${digits}`;
  if (digits.startsWith("8") && digits.length === 9) return `+370${digits.slice(1)}`;
  if (digits.length === 8 && /^[3-9]/.test(digits)) return `+370${digits}`;

  return trimmed;
}

/** Digits of the normalized number — what two numbers are compared by. */
export function phoneKey(raw: string | null | undefined): string | null {
  const normalized = normalizePhone(raw);
  const digits = normalized?.replace(/\D/g, "");
  return digits || null;
}

/**
 * A search box entry that looks like (part of) a phone number, turned into
 * the digits it would have in the stored form — so "8612" finds
 * "+37061234567". Null when the entry isn't phone-like.
 */
export function phoneSearchTerm(query: string): string | null {
  const trimmed = query.trim();
  if (!/^[\d\s()+-]+$/.test(trimmed)) return null;

  const digits = trimmed.replace(/\D/g, "");
  if (digits.length < 3) return null;
  if (digits.startsWith("00")) return digits.slice(2);
  if (!trimmed.startsWith("+") && digits.startsWith("8")) return `370${digits.slice(1)}`;
  return digits;
}

/**
 * A stored number as people read it: "+37061234567" → "+370 612 34567".
 * Other numbers are shown as stored. Display only — links and search keep
 * using the stored form.
 */
export function formatPhone(raw: string | null | undefined): string {
  const value = raw?.trim() ?? "";
  const lt = value.match(/^\+370(\d{3})(\d{5})$/);
  if (lt) return `+370 ${lt[1]} ${lt[2]}`;
  return value;
}

/** A tel: link for a number in any of the forms it may be stored in. */
export function telHref(phone: string) {
  return `tel:${phone.replace(/[^\d+]/g, "")}`;
}
