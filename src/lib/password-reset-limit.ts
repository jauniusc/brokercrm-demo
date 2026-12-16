import type { SupabaseClient } from "@supabase/supabase-js";

// At most this many reset mails per address an hour, and this many in total
// an hour — enough for anyone who genuinely forgot, far too few to flood an
// inbox or run up the mail bill.
const PER_ADDRESS_PER_HOUR = 3;
const TOTAL_PER_HOUR = 200;
const HOUR_MS = 60 * 60 * 1000;

async function sha256Hex(value: string) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

// Used only when the table from 20261017050000 isn't there yet: a per-
// instance memory, which is what the form had before.
const memory = new Map<string, number[]>();

function allowedInMemory(key: string) {
  const now = Date.now();
  const recent = (memory.get(key) ?? []).filter((t) => now - t < HOUR_MS);
  if (recent.length >= PER_ADDRESS_PER_HOUR) return false;
  recent.push(now);
  memory.set(key, recent);
  return true;
}

/**
 * Records a reset request for `email` and says whether a mail may go out.
 * Expects the service-role client — the log table has no policies.
 */
export async function allowPasswordResetMail(admin: SupabaseClient, email: string) {
  const emailHash = await sha256Hex(email.trim().toLowerCase());
  const since = new Date(Date.now() - HOUR_MS).toISOString();

  const [perAddress, total] = await Promise.all([
    admin
      .from("password_reset_requests")
      .select("id", { count: "exact", head: true })
      .eq("email_hash", emailHash)
      .gte("created_at", since),
    admin
      .from("password_reset_requests")
      .select("id", { count: "exact", head: true })
      .gte("created_at", since),
  ]);

  if (perAddress.error || total.error) {
    // 42P01: the migration hasn't been applied yet.
    console.error("Password reset limit lookup failed:", perAddress.error ?? total.error);
    return allowedInMemory(emailHash);
  }

  if ((perAddress.count ?? 0) >= PER_ADDRESS_PER_HOUR || (total.count ?? 0) >= TOTAL_PER_HOUR) {
    return false;
  }

  const { error } = await admin.from("password_reset_requests").insert({ email_hash: emailHash });
  if (error) console.error("Password reset limit insert failed:", error);

  // Old rows aren't needed past the hour they count for.
  if (Math.random() < 0.05) {
    await admin
      .from("password_reset_requests")
      .delete()
      .lt("created_at", new Date(Date.now() - 24 * HOUR_MS).toISOString());
  }

  return true;
}
