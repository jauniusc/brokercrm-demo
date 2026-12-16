// One password rule for every place a password is chosen (first sign-in,
// reset, settings). Supabase Auth only enforces the length; the rest is
// checked here before the request is made.
export const PASSWORD_MIN_LENGTH = 8;

const COMMON_PASSWORDS = new Set([
  "12345678",
  "123456789",
  "1234567890",
  "password",
  "password1",
  "qwerty123",
  "qwertyui",
  "slaptazodis",
  "slaptažodis",
  "11111111",
  "00000000",
  "abcd1234",
  "iloveyou",
  "broker123",
  "brokercrm",
]);

/** A Lithuanian message describing what's wrong, or null if the password is acceptable. */
export function passwordProblem(password: string, email?: string | null): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) {
    return `Slaptažodis turi būti bent ${PASSWORD_MIN_LENGTH} simbolių.`;
  }
  if (!/\p{L}/u.test(password) || !/\d/.test(password)) {
    return "Slaptažodyje turi būti ir raidžių, ir skaičių.";
  }
  if (COMMON_PASSWORDS.has(password.toLowerCase())) {
    return "Šis slaptažodis per daug paplitęs — sugalvok kitą.";
  }
  const localPart = email?.split("@")[0]?.toLowerCase();
  if (localPart && localPart.length >= 4 && password.toLowerCase().includes(localPart)) {
    return "Slaptažodis neturi sutapti su el. pašto adresu.";
  }
  return null;
}

const AUTH_PASSWORD_ERRORS: [RegExp, string][] = [
  [/different from the old password/i, "Naujas slaptažodis turi skirtis nuo dabartinio."],
  [/at least \d+ characters/i, `Slaptažodis turi būti bent ${PASSWORD_MIN_LENGTH} simbolių.`],
  [/weak|pwned|leaked|known to be/i, "Šis slaptažodis per silpnas arba nutekėjęs — sugalvok kitą."],
  [/reauthenticat/i, "Saugumo sumetimais prisijunk iš naujo ir pakartok."],
  [/session|jwt|expired/i, "Sesija pasibaigė — prisijunk iš naujo."],
  [/rate limit|too many/i, "Per daug bandymų. Palauk kelias minutes."],
];

/** Supabase Auth's English error for a password change, in Lithuanian. */
export function authPasswordErrorMessage(message: string) {
  for (const [pattern, text] of AUTH_PASSWORD_ERRORS) {
    if (pattern.test(message)) return text;
  }
  return "Nepavyko pakeisti slaptažodžio. Bandyk dar kartą.";
}
