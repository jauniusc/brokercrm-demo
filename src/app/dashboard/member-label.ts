// Plain helpers with no client-only behavior — kept separate from
// avatar.tsx (which is a client component for its hover-card interactivity)
// so server components can still call these directly.

export function firstName(fullName: string | null | undefined, email: string) {
  if (fullName?.trim()) return fullName.trim().split(/\s+/)[0];
  return email.split("@")[0];
}

// Full display name (falls back to the email's local-part when no name is
// set) — used wherever a member needs to be identified by more than just
// their first name, e.g. in pickers and select dropdowns.
export function memberLabel(fullName: string | null | undefined, email: string) {
  return fullName?.trim() || email.split("@")[0];
}
