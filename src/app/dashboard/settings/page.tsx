import { getAuthUser } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { PasswordForm } from "./password-form";
import { disconnectGoogleCalendar, updateListingSignature, updateProfileName } from "./actions";
import { AvatarUpload } from "./avatar-upload";
import { ProfileDetailsForm } from "./profile-details-form";
import { ToastForm } from "../toast-form";

const roleLabels: Record<string, string> = {
  owner: "Savininkas",
  admin: "Administratorius",
  agent: "Brokeris",
};

const GOOGLE_ERROR_MESSAGES: Record<string, string> = {
  invalid_state: "Prisijungimo sesija pasibaigė — bandyk dar kartą.",
  missing_config: "Google Calendar dar nesukonfigūruotas serveryje.",
  token_exchange_failed: "Nepavyko baigti prisijungimo prie Google.",
  save_failed: "Nepavyko išsaugoti Google prieigos. Bandyk dar kartą.",
  access_denied: "Prisijungimas prie Google atšauktas.",
  demo: "Demo versijoje Google Calendar prijungti negalima.",
  no_refresh_token:
    "Google negrąžino ilgalaikės prieigos. Nueik į Google paskyros nustatymus, " +
    "atšauk šios sistemos leidimą (Security → Third-party access) ir bandyk jungtis iš naujo.",
};

export const metadata = { title: "Nustatymai" };

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ google?: string; google_error?: string }>;
}) {
  const { google, google_error: googleError } = await searchParams;

  const supabase = await createClient();

  const user = await getAuthUser();

  if (!user) redirect("/login?redirect=/dashboard/settings");

  const { data: profile } = await supabase
    .from("profiles")
    .select(
      "role, full_name, avatar_url, organizations ( name ), bio, phone, specializations, languages, testimonials, listing_signature",
    )
    .eq("id", user.id)
    .single();

  const organization = profile?.organizations as unknown as {
    name: string;
  } | null;

  // Tokens themselves are unreadable from a user session (see
  // user_google_tokens) — only the yes/no connection state is exposed.
  const { data: googleConnectedResult } = await supabase.rpc("google_calendar_connected");
  const googleConnected = googleConnectedResult === true;

  return (
    <div className="max-w-3xl space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-navy-950">
          Nustatymai
        </h1>
        <p className="mt-1 text-sm text-navy-950/60">
          Tavo paskyros informacija ir slaptažodis.
        </p>
      </div>

      <div className="card p-6">
        <p className="mb-3 text-sm font-semibold text-navy-950">Profilio nuotrauka</p>
        <AvatarUpload
          userId={user.id}
          email={user.email ?? ""}
          fullName={profile?.full_name ?? null}
          avatarUrl={profile?.avatar_url ?? null}
        />
      </div>

      <div className="card p-6">
        <p className="mb-3 text-sm font-semibold text-navy-950">Vardas</p>
        <ToastForm action={updateProfileName} successMessage="Vardas išsaugotas" className="flex flex-wrap items-end gap-2">
          <div className="flex-1 min-w-[160px]">
            <label className="field-label">Rodomas vardas</label>
            <input
              type="text"
              name="full_name"
              defaultValue={profile?.full_name ?? ""}
              placeholder="Vardas Pavardė"
              className="field-input"
            />
          </div>
          <button type="submit" className="btn-secondary">
            Išsaugoti
          </button>
        </ToastForm>
      </div>

      <div className="card p-6">
        <p className="mb-1 text-sm font-semibold text-navy-950">Profilio informacija</p>
        <p className="mb-3 text-xs text-navy-950/50">
          Matoma kolegoms ir klientams, kai užvedi pelę ant tavo vardo.
        </p>
        <ProfileDetailsForm
          bio={profile?.bio ?? null}
          phone={profile?.phone ?? null}
          specializations={profile?.specializations ?? null}
          languages={profile?.languages ?? null}
          testimonials={(profile?.testimonials as { author: string; text: string }[] | null) ?? null}
        />
      </div>

      <div className="card p-6">
        <p className="mb-1 text-sm font-semibold text-navy-950">Parašas skelbimų aprašymuose</p>
        <p className="mb-3 text-xs text-navy-950/50">
          Pridedamas aprašymo pabaigoje kiekvieną kartą, kai AI sukuria skelbimo aprašymą. Palikus
          tuščią, bus pridėti tavo vardas, telefonas ir el. paštas.
        </p>
        <ToastForm action={updateListingSignature} successMessage="Parašas išsaugotas" className="space-y-3">
          <textarea
            name="listing_signature"
            rows={4}
            maxLength={1000}
            defaultValue={profile?.listing_signature ?? ""}
            placeholder={"Daugiau informacijos suteiks brokeris Jonas Jonaitis\nTel. +370 600 00000\nwww.agentura.lt"}
            className="field-input"
          />
          <button type="submit" className="btn-secondary">
            Išsaugoti
          </button>
        </ToastForm>
      </div>

      <div className="card grid grid-cols-1 sm:grid-cols-2 gap-4 p-6">
        <div>
          <p className="text-xs font-medium text-navy-950/50">El. paštas</p>
          <p className="font-semibold text-navy-950">{user.email}</p>
        </div>

        {organization && (
          <div>
            <p className="text-xs font-medium text-navy-950/50">
              Organizacija
            </p>
            <p className="font-semibold text-navy-950">
              {organization.name}
              {profile?.role && (
                <span className="ml-1 font-normal text-navy-950/60">
                  ({roleLabels[profile.role] ?? profile.role})
                </span>
              )}
            </p>
          </div>
        )}
      </div>

      <div className="card p-6">
        <p className="mb-3 text-sm font-semibold text-navy-950">
          Slaptažodžio keitimas
        </p>
        <PasswordForm email={user.email} />
      </div>

      <div className="card p-6">
        <p className="mb-1 text-sm font-semibold text-navy-950">
          Google Calendar
        </p>
        <p className="mb-3 text-xs text-navy-950/50">
          Prijungus, CRM&apos;e sukurtos užduotys automatiškai atsiras ir tavo
          Google kalendoriuje.
        </p>

        {googleConnected && (
          <p className="mb-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-700">
            Jei prisijungei prieš CRM užduočių sinchronizavimo į Google
            atsiradimą, atjunk ir prijunk iš naujo — reikia papildomo leidimo
            rašyti į kalendorių.
          </p>
        )}

        {google === "connected" && (
          <p className="mb-3 rounded-lg bg-green-50 px-3 py-2 text-sm text-green-700">
            Sėkmingai prijungta!
          </p>
        )}

        {googleError && (
          <p className="mb-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-600">
            {/* Never echo the raw query value — anyone can craft that link. */}
            {GOOGLE_ERROR_MESSAGES[googleError] ?? "Nepavyko prisijungti prie Google. Bandyk dar kartą."}
          </p>
        )}

        {googleConnected ? (
          <div className="flex items-center justify-between">
            <span className="badge bg-green-100 text-green-700">
              Prijungta
            </span>
            <form action={disconnectGoogleCalendar}>
              <button type="submit" className="btn-danger btn-sm">
                Atjungti
              </button>
            </form>
          </div>
        ) : (
          <a href="/api/auth/google" className="btn-primary inline-block">
            Prijungti Google Calendar
          </a>
        )}
      </div>
    </div>
  );
}
