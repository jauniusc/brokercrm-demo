import type { SupabaseClient } from "@supabase/supabase-js";
import { DEMO_AI_DISABLED_MESSAGE, DEMO_MODE } from "@/lib/demo";
import { AI_COOLDOWN_SECONDS, AI_DAILY_LIMIT_PER_USER } from "@/app/dashboard/listings/ai-limits";

type LimitRow = { allowed: boolean; wait_seconds: number; daily_remaining: number };

/**
 * Takes one request from the signed-in user's AI budget (a short cooldown
 * plus a daily cap, kept in the database — see check_and_record_ai_request)
 * and says why not when it's spent. Every AI call goes through this.
 */
export async function reserveAiRequest(
  supabase: SupabaseClient,
  cooldownSeconds: number = AI_COOLDOWN_SECONDS,
): Promise<{ error: string } | { error?: undefined; dailyRemaining: number }> {
  // Belt and braces: every AI action already checks demo mode first.
  if (DEMO_MODE) return { error: DEMO_AI_DISABLED_MESSAGE };

  const { data, error } = await supabase.rpc("check_and_record_ai_request", {
    p_cooldown_seconds: cooldownSeconds,
    p_daily_limit: AI_DAILY_LIMIT_PER_USER,
  });

  if (error) {
    console.error("AI rate limit check failed:", error);
    return { error: "Nepavyko patikrinti AI užklausų limito — pabandykite dar kartą." };
  }

  const limit = (data as LimitRow[] | null)?.[0];
  if (!limit?.allowed) {
    // A refusal with no wait means the daily cap, not the cooldown.
    return {
      error:
        limit && limit.wait_seconds > 0
          ? `Palaukite ${limit.wait_seconds} s prieš kitą AI užklausą.`
          : `Pasiektas dienos AI užklausų limitas (${AI_DAILY_LIMIT_PER_USER}). Pabandykite rytoj.`,
    };
  }

  return { dailyRemaining: limit.daily_remaining };
}
