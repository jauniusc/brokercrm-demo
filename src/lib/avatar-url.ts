// An avatar URL is only ever a public link into the avatars bucket, inside
// the profile owner's own folder — the upload code builds exactly that.
// Anything else (an outside tracking pixel, another user's photo) is
// refused before it reaches the profile row.
export function isOwnAvatarUrl(url: string, userId: string) {
  const base = process.env.NEXT_PUBLIC_SUPABASE_URL;
  if (!base) return false;
  try {
    const parsed = new URL(url);
    const expected = new URL(base);
    return (
      parsed.origin === expected.origin &&
      parsed.pathname.startsWith(`/storage/v1/object/public/avatars/${userId}/`) &&
      !parsed.pathname.includes("..")
    );
  } catch {
    return false;
  }
}
