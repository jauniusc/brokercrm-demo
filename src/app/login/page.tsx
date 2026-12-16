"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { DEMO_ACCOUNTS, DEMO_MODE, DEMO_PASSWORD } from "@/lib/demo";

// Where to go after signing in: the page that sent the user here (e.g. a
// task link a colleague shared), but only if it's a path on this site —
// never "//other.site" or an absolute URL.
function redirectTarget() {
  const target = new URLSearchParams(window.location.search).get("redirect");
  return target && target.startsWith("/") && !target.startsWith("//") && !target.startsWith("/\\")
    ? target
    : "/dashboard";
}

const AUTH_ERROR_MESSAGES: Record<string, string> = {
  "Invalid login credentials": "Neteisingas el. paštas arba slaptažodis.",
  "Email not confirmed": "El. paštas dar nepatvirtintas.",
  "Too many requests": "Per daug bandymų. Palauk kelias minutes ir bandyk vėl.",
};

function authErrorMessage(message: string) {
  return AUTH_ERROR_MESSAGES[message] ?? message;
}

export default function LoginPage() {
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [googleLoading, setGoogleLoading] = useState(false);

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    await signIn(email, password);
  }

  async function signIn(loginEmail: string, loginPassword: string) {
    setError("");
    setLoading(true);

    const supabase = createClient();

    const { error } = await supabase.auth.signInWithPassword({
      email: loginEmail,
      password: loginPassword,
    });

    if (error) {
      setError(authErrorMessage(error.message));
      setLoading(false);
      return;
    }

    router.replace(redirectTarget());
    router.refresh();
  }

  async function handleGoogleLogin() {
    setError("");
    setGoogleLoading(true);

    const supabase = createClient();

    const redirectTo = `${window.location.origin}/auth/callback?next=${encodeURIComponent(redirectTarget())}`;

    const { error } = await supabase.auth.signInWithOAuth({
      provider: "google",
      options: {
        redirectTo,
      },
    });

    if (error) {
      setError(authErrorMessage(error.message));
      setGoogleLoading(false);
    }
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-navy-950 px-4 py-10">
      <div className="pointer-events-none absolute -top-40 -right-32 h-96 w-96 rounded-full bg-navy-600/30 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -left-24 h-96 w-96 rounded-full bg-navy-700/40 blur-3xl" />

      <div className="relative grid w-full max-w-4xl overflow-hidden rounded-3xl shadow-2xl shadow-navy-950/50 sm:grid-cols-2">
        {/* Branding panel */}
        <div className="hidden flex-col justify-between bg-navy-900 p-10 text-white sm:flex">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white text-lg font-extrabold text-navy-900">
            B
          </div>

          <div>
            <h1 className="text-3xl font-extrabold tracking-tight">
              Broker CRM
            </h1>
            <p className="mt-3 text-navy-200">
              Vienoje vietoje — organizacijos, brokeriai ir NT skelbimai.
            </p>
          </div>

          <p className="text-xs text-navy-300">
            © {new Date().getFullYear()} Broker CRM ·{" "}
            <a href="/privacy" className="hover:text-white hover:underline">
              Privatumas
            </a>{" "}
            ·{" "}
            <a href="/terms" className="hover:text-white hover:underline">
              Sąlygos
            </a>
          </p>
        </div>

        {/* Form panel */}
        <div className="bg-white p-8 sm:p-10">
          <div className="mb-6">
            <h2 className="text-2xl font-bold text-navy-950">Sveiki sugrįžę</h2>

            <p className="mt-1 text-sm text-navy-950/60">
              Prisijunkite prie savo paskyros
            </p>
          </div>

          <form onSubmit={handleLogin} className="space-y-3">
            <input
              type="email"
              autoComplete="email"
              placeholder="El. paštas"
              aria-label="El. paštas"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="field-input"
              required
            />

            <input
              type="password"
              autoComplete="current-password"
              placeholder="Slaptažodis"
              aria-label="Slaptažodis"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="field-input"
              required
            />

            <button
              type="submit"
              disabled={loading || googleLoading}
              className="btn-primary w-full"
            >
              {loading ? "Jungiamasi..." : "Prisijungti"}
            </button>

            {!DEMO_MODE && (
              <p className="text-right text-sm">
                <a
                  href="/auth/forgot-password"
                  className="font-medium text-navy-950/60 hover:text-navy-950 hover:underline"
                >
                  Pamiršai slaptažodį?
                </a>
              </p>
            )}
          </form>

          <div className="my-6 flex items-center gap-3">
            <div className="h-px flex-1 bg-navy-900/10" />
            <span className="text-xs font-medium text-navy-950/40">ARBA</span>
            <div className="h-px flex-1 bg-navy-900/10" />
          </div>

          {DEMO_MODE ? (
            <div className="space-y-2">
              <p className="text-sm font-medium text-navy-950">
                Demo versija: prisijunk vienu paspaudimu
              </p>
              {DEMO_ACCOUNTS.map((account) => (
                <button
                  key={account.email}
                  type="button"
                  onClick={() => signIn(account.email, DEMO_PASSWORD)}
                  disabled={loading}
                  className="btn-secondary flex w-full flex-col items-start text-left"
                >
                  <span className="font-semibold">
                    {account.label} · {account.name}
                  </span>
                  <span className="text-xs font-normal text-navy-950/60">
                    {account.description}
                  </span>
                </button>
              ))}
              <p className="pt-1 text-xs text-navy-950/50">
                Visi duomenys išgalvoti ir reguliariai atstatomi.
              </p>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleGoogleLogin}
              disabled={loading || googleLoading}
              className="btn-secondary w-full"
            >
              {googleLoading ? "Jungiamasi prie Google..." : "Tęsti su Google"}
            </button>
          )}

          {error && (
            <p className="mt-4 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
              {error}
            </p>
          )}

          {/* The branding panel with these links is hidden on a phone. */}
          <p className="mt-6 text-center text-xs text-navy-950/40 sm:hidden">
            <a href="/privacy" className="hover:underline">
              Privatumo politika
            </a>{" "}
            ·{" "}
            <a href="/terms" className="hover:underline">
              Naudojimo sąlygos
            </a>
          </p>
        </div>
      </div>
    </main>
  );
}
