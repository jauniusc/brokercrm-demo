"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { authPasswordErrorMessage, passwordProblem } from "@/lib/password-policy";

export default function SetPasswordPage() {
  const router = useRouter();
  const [checking, setChecking] = useState(true);
  const [sessionValid, setSessionValid] = useState(false);
  const [email, setEmail] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    async function checkSession() {
      const supabase = createClient();

      const {
        data: { user },
      } = await supabase.auth.getUser();

      setSessionValid(!!user);
      setEmail(user?.email ?? null);
      setChecking(false);
    }

    checkSession();
  }, []);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");

    const problem = passwordProblem(password, email);
    if (problem) {
      setError(problem);
      return;
    }

    if (password !== confirmPassword) {
      setError("Slaptažodžiai nesutampa.");
      return;
    }

    setLoading(true);

    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password });

    if (error) {
      setError(authPasswordErrorMessage(error.message));
      setLoading(false);
      return;
    }

    router.replace("/dashboard");
  }

  return (
    <main className="relative flex min-h-screen items-center justify-center overflow-hidden bg-navy-950 px-4">
      <div className="pointer-events-none absolute -top-40 -right-32 h-96 w-96 rounded-full bg-navy-600/30 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-40 -left-24 h-96 w-96 rounded-full bg-navy-700/40 blur-3xl" />

      <div className="relative w-full max-w-sm rounded-3xl bg-white p-8 shadow-2xl shadow-navy-950/50">
        <div className="mb-6">
          <div className="mb-4 flex h-10 w-10 items-center justify-center rounded-xl bg-navy-900 text-sm font-extrabold text-white">
            B
          </div>
          <h1 className="text-2xl font-bold text-navy-950">Broker CRM</h1>

          <p className="mt-1 text-sm text-navy-950/60">
            Susikurk slaptažodį savo paskyrai
          </p>
        </div>

        {checking && (
          <p className="text-sm text-navy-950/40">Kraunama...</p>
        )}

        {!checking && !sessionValid && (
          <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
            Nuoroda negalioja arba jau pasibaigusi. Paprašyk administratoriaus
            pakviesti tave iš naujo, arba{" "}
            <a href="/login" className="underline">
              prisijunk
            </a>
            , jei slaptažodį jau turi.
          </p>
        )}

        {!checking && sessionValid && (
          <form onSubmit={handleSubmit} className="space-y-3">
            <input
              type="password"
              placeholder="Naujas slaptažodis"
              autoComplete="new-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="field-input"
              minLength={8}
              required
            />

            <input
              type="password"
              placeholder="Pakartok slaptažodį"
              autoComplete="new-password"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="field-input"
              minLength={8}
              required
            />

            <p className="text-xs text-navy-950/50">
              Bent 8 simbolių, su raidėmis ir skaičiais.
            </p>

            <button
              type="submit"
              disabled={loading}
              className="btn-primary w-full"
            >
              {loading ? "Saugoma..." : "Nustatyti slaptažodį"}
            </button>

            {error && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
                {error}
              </p>
            )}
          </form>
        )}
      </div>
    </main>
  );
}
