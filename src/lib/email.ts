import { DEMO_DISABLED_MESSAGE, DEMO_MODE } from "@/lib/demo";

export async function sendEmail({
  to,
  subject,
  html,
}: {
  to: string;
  subject: string;
  html: string;
}) {
  if (DEMO_MODE) throw new Error(`Laiškai nesiunčiami. ${DEMO_DISABLED_MESSAGE}`);

  const apiKey = process.env.RESEND_API_KEY;
  const from = process.env.EMAIL_FROM_ADDRESS || "Broker CRM <onboarding@resend.dev>";

  if (!apiKey) {
    throw new Error(
      "Trūksta RESEND_API_KEY aplinkos kintamojo — be jo laiškų siųsti negalima.",
    );
  }

  const response = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ from, to, subject, html }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!response.ok) {
    // Resend's own explanation goes to the log; the person sees a plain
    // message (the body can name the sending domain and account limits).
    console.error("Resend request failed:", response.status, await response.text());
    throw new Error("Nepavyko išsiųsti laiško.");
  }
}

export function generateTempPassword(length = 12) {
  const chars =
    "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789!@#$%^&*";
  const values = crypto.getRandomValues(new Uint32Array(length));
  return Array.from(values, (v) => chars[v % chars.length]).join("");
}
