"use client";

import { useState } from "react";
import { requestPasswordReset } from "./actions";

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setLoading(true);

    try {
      const formData = new FormData();
      formData.set("email", email);
      const result = await requestPasswordReset(formData);
      if (result?.error) setError(result.error);
      else setSent(true);
    } catch {
      setError("Nepavyko išsiųsti. Bandyk dar kartą.");
    } finally {
      setLoading(false);
    }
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
          <h1 className="text-2xl font-bold text-navy-950">Pamiršai slaptažodį?</h1>

          <p className="mt-1 text-sm text-navy-950/60">
            Įvesk el. paštą — atsiųsime nuorodą nusistatyti naują slaptažodį.
          </p>
        </div>

        {sent ? (
          <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
            Jei šiuo adresu yra paskyra, laiškas su nuoroda jau keliauja. Patikrink ir
            „Šlamšto“ aplanką.
          </p>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-3">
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

            <button type="submit" disabled={loading} className="btn-primary w-full">
              {loading ? "Siunčiama..." : "Siųsti nuorodą"}
            </button>

            {error && (
              <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">{error}</p>
            )}
          </form>
        )}

        <p className="mt-6 text-center text-sm">
          <a href="/login" className="font-medium text-navy-950/60 hover:text-navy-950 hover:underline">
            ← Grįžti į prisijungimą
          </a>
        </p>
      </div>
    </main>
  );
}
