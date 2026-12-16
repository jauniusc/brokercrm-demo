"use client";

import { useState } from "react";
import { authPasswordErrorMessage, passwordProblem } from "@/lib/password-policy";
import { showToast } from "../toast";
import { DEMO_DISABLED_MESSAGE, DEMO_MODE } from "@/lib/demo";

export function PasswordForm({ email }: { email?: string | null }) {
  // Demo accounts are shared, so nobody may change their password.
  if (DEMO_MODE) {
    return (
      <p className="rounded-lg bg-navy-50 px-3 py-2 text-sm text-navy-950/70">
        Slaptažodžio keitimas: {DEMO_DISABLED_MESSAGE.toLowerCase()}
      </p>
    );
  }
  return <PasswordFormFields email={email} />;
}

function PasswordFormFields({ email }: { email?: string | null }) {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [loading, setLoading] = useState(false);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError("");
    setSuccess(false);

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

    // Loaded on submit rather than with the settings page: the browser
    // Supabase client is the largest chunk the app has.
    const { createClient } = await import("@/lib/supabase/client");
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password });

    setLoading(false);

    if (error) {
      setError(authPasswordErrorMessage(error.message));
      return;
    }

    setPassword("");
    setConfirmPassword("");
    setSuccess(true);
    showToast("Slaptažodis atnaujintas");
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div>
        <label className="field-label">Naujas slaptažodis</label>
        <input
          type="password"
          autoComplete="new-password"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          minLength={8}
          required
          className="field-input"
        />
      </div>

      <div>
        <label className="field-label">Pakartok slaptažodį</label>
        <input
          type="password"
          autoComplete="new-password"
          value={confirmPassword}
          onChange={(e) => setConfirmPassword(e.target.value)}
          minLength={8}
          required
          className="field-input"
        />
      </div>

      <p className="text-xs text-navy-950/50">
        Bent 8 simbolių, su raidėmis ir skaičiais.
      </p>

      <button type="submit" disabled={loading} className="btn-primary">
        {loading ? "Saugoma..." : "Keisti slaptažodį"}
      </button>

      {error && (
        <p className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
          {error}
        </p>
      )}

      {success && (
        <p className="rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
          Slaptažodis atnaujintas.
        </p>
      )}
    </form>
  );
}
