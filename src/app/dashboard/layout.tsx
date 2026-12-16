import { getAuthUser, getCurrentProfile } from "@/lib/auth";
import { Select } from "@/app/dashboard/select";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { switchOrganization } from "./actions";
import { MobileNavShell } from "./mobile-nav-shell";
import { MemberChip } from "./avatar";
import { AssistantPanel } from "./assistant/assistant-panel";
import { SidebarNav } from "./sidebar-nav";
import { DEMO_MODE } from "@/lib/demo";

async function signOut() {
  "use server";

  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/login");
}

export default async function DashboardLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const supabase = await createClient();

  const user = await getAuthUser();

  if (!user) redirect("/login?redirect=/dashboard");

  // Both depend only on who's signed in, so they're fetched together.
  const [profile, { data: membershipRows, error: membershipsError }] = await Promise.all([
    getCurrentProfile(),
    supabase.from("org_memberships").select("org_id, organizations ( name )").eq("user_id", user.id),
  ]);

  // A logged-in user with no org membership and no platform-admin access
  // has nothing to do in the dashboard — showing them the full sidebar
  // would just be a wall of links that 403 or render empty. Show a plain
  // "not assigned yet" screen instead, no menu at all.
  if (!profile?.org_id && !profile?.is_platform_admin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-navy-50 p-6">
        <div className="max-w-sm space-y-4 text-center">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-navy-950 text-lg font-extrabold text-white">
            B
          </div>
          <div>
            <h1 className="text-lg font-bold text-navy-950">
              Paskyra nepriskirta organizacijai
            </h1>
            <p className="mt-2 text-sm text-navy-950/60">
              Tavo paskyra ({user.email}) dar nepriskirta jokiai organizacijai.
              Susisiek su savo organizacijos administratoriumi, kad būtum
              pridėtas.
            </p>
          </div>
          <form action={signOut}>
            <button type="submit" className="btn-secondary">
              Atsijungti
            </button>
          </form>
        </div>
      </div>
    );
  }

  const organization = profile?.organizations as unknown as {
    name: string;
  } | null;

  if (membershipsError) {
    console.error("Failed to load org_memberships:", membershipsError);
  }

  const memberships = (membershipRows ?? [])
    .map((m) => {
      const org = m.organizations as unknown as { name: string } | null;
      return org ? { org_id: m.org_id as string, name: org.name } : null;
    })
    .filter((m): m is { org_id: string; name: string } => m !== null)
    .sort((a, b) => a.name.localeCompare(b.name));

  const sidebar = (
      <aside className="flex h-full w-64 flex-col overflow-y-auto bg-navy-950 p-4 text-navy-100">
        <Link
          href="/dashboard"
          className="mb-8 flex items-center gap-3 rounded-lg px-2 py-1 -mx-2 transition-colors hover:bg-white/10"
        >
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white text-sm font-extrabold text-navy-900">
            B
          </div>
          <div className="min-w-0">
            <p className="truncate text-sm font-bold text-white">
              Broker CRM
            </p>
            {organization && (
              <p className="truncate text-xs text-navy-300">
                {organization.name}
              </p>
            )}
          </div>
        </Link>

        {DEMO_MODE && (
          <p className="mb-4 rounded-lg bg-amber-400/15 px-3 py-2 text-xs text-amber-100">
            Demo versija: visi duomenys išgalvoti ir kas naktį atstatomi.
          </p>
        )}

        {membershipsError && (
          <p className="mb-4 rounded-lg bg-red-500/10 px-3 py-2 text-xs text-red-300">
            Nepavyko įkelti organizacijų sąrašo.
          </p>
        )}

        {memberships.length > 1 && (
          <form
            action={switchOrganization}
            className="mb-6 space-y-1.5 rounded-xl bg-white/5 p-3"
          >
            <label className="block text-xs font-medium text-navy-300">
              Aktyvi organizacija
            </label>
            <Select
              name="org_id"
              defaultValue={profile?.org_id ?? ""}
              className="w-full rounded-lg border border-white/10 bg-navy-900 px-2 py-1.5 text-sm text-white"
            >
              {memberships.map((m) => (
                <option key={m.org_id} value={m.org_id}>
                  {m.name}
                </option>
              ))}
            </Select>
            <button
              type="submit"
              className="w-full rounded-lg bg-white/10 px-2 py-1.5 text-xs font-medium text-white hover:bg-white/20"
            >
              Pereiti
            </button>
          </form>
        )}

        <SidebarNav showAdmin={!!profile?.is_platform_admin} />

        <div className="mt-6 flex items-center gap-3 border-t border-white/10 pt-4">
          <MemberChip
            id={user.id}
            email={user.email ?? ""}
            fullName={profile?.full_name}
            avatarUrl={profile?.avatar_url}
            size={32}
            className="min-w-0 flex-1 truncate text-xs text-navy-300"
          />

          <Link
            href="/dashboard/settings"
            title="Nustatymai"
            aria-label="Nustatymai"
            className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-navy-300 transition-colors hover:bg-white/10 hover:text-white"
          >
            <svg
              viewBox="0 0 24 24"
              fill="none"
              strokeWidth={1.8}
              stroke="currentColor"
              className="h-4 w-4"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M12 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6Z"
              />
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M19.4 15a1.65 1.65 0 0 0 .33 1.82l.06.06a2 2 0 1 1-2.83 2.83l-.06-.06a1.65 1.65 0 0 0-1.82-.33 1.65 1.65 0 0 0-1 1.51V21a2 2 0 1 1-4 0v-.09a1.65 1.65 0 0 0-1.08-1.51 1.65 1.65 0 0 0-1.82.33l-.06.06a2 2 0 1 1-2.83-2.83l.06-.06a1.65 1.65 0 0 0 .33-1.82 1.65 1.65 0 0 0-1.51-1H3a2 2 0 1 1 0-4h.09a1.65 1.65 0 0 0 1.51-1.08 1.65 1.65 0 0 0-.33-1.82l-.06-.06a2 2 0 1 1 2.83-2.83l.06.06a1.65 1.65 0 0 0 1.82.33H9a1.65 1.65 0 0 0 1-1.51V3a2 2 0 1 1 4 0v.09a1.65 1.65 0 0 0 1 1.51 1.65 1.65 0 0 0 1.82-.33l.06-.06a2 2 0 1 1 2.83 2.83l-.06.06a1.65 1.65 0 0 0-.33 1.82V9a1.65 1.65 0 0 0 1.51 1H21a2 2 0 1 1 0 4h-.09a1.65 1.65 0 0 0-1.51 1Z"
              />
            </svg>
          </Link>

          <form action={signOut}>
            <button
              type="submit"
              title="Atsijungti"
              aria-label="Atsijungti"
              className="flex h-8 w-8 items-center justify-center rounded-lg text-navy-300 transition-colors hover:bg-white/10 hover:text-white"
            >
              <svg
                viewBox="0 0 24 24"
                fill="none"
                strokeWidth={1.8}
                stroke="currentColor"
                className="h-4 w-4"
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"
                />
              </svg>
            </button>
          </form>
        </div>
      </aside>
  );

  return (
    <MobileNavShell sidebar={sidebar}>
      {children}
      <AssistantPanel />
    </MobileNavShell>
  );
}
