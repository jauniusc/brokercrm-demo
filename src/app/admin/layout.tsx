import { getAuthUser } from "@/lib/auth";
import Link from "next/link";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";

export default async function AdminLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const supabase = await createClient();

  const user = await getAuthUser();

  if (!user) redirect("/login?redirect=/admin");

  const { data: profile } = await supabase
    .from("profiles")
    .select("is_platform_admin")
    .eq("id", user.id)
    .single();

  if (!profile?.is_platform_admin) redirect("/dashboard");

  return (
    <div className="min-h-screen bg-navy-50">
      <header className="bg-navy-950 px-4 py-4 sm:px-8">
        <nav className="flex flex-wrap items-center gap-x-6 gap-y-2">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-xs font-extrabold text-navy-900">
              B
            </div>
            <span className="text-sm font-bold text-white">
              Broker CRM <span className="text-navy-300">· Admin</span>
            </span>
          </div>

          <Link
            href="/admin/organizations"
            className="text-sm font-medium text-navy-200 hover:text-white"
          >
            Organizacijos
          </Link>

          <Link
            href="/dashboard"
            className="ml-auto text-sm font-medium text-navy-200 hover:text-white"
          >
            ← Į CRM
          </Link>
        </nav>
      </header>

      <main className="p-4 sm:p-8">{children}</main>
    </div>
  );
}
