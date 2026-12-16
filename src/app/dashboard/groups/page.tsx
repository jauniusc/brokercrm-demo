import { getAuthUser, getCurrentProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { redirect } from "next/navigation";
import { GroupsManager } from "./groups-manager";
import { getAllOrgMembers } from "../get-org-members";

export const metadata = { title: "Grupės" };

export default async function GroupsPage() {
  const supabase = await createClient();

  const user = await getAuthUser();

  if (!user) redirect("/login?redirect=/dashboard/groups");

  const profile = await getCurrentProfile();

  if (!profile?.org_id) {
    return (
      <div>
        <h1 className="text-2xl font-bold text-navy-950">Grupės</h1>
        <p className="mt-2 text-sm text-navy-950/60">
          Turi priklausyti organizacijai, kad galėtum matyti grupes.
        </p>
      </div>
    );
  }

  const allMembers = await getAllOrgMembers(supabase, profile.org_id);

  const { data: groupRows } = await supabase
    .from("groups")
    .select("id, name")
    .order("created_at");

  const { data: memberRows } = await supabase
    .from("group_members")
    .select("group_id, user_id");

  const groups = (groupRows ?? []).map((g) => ({
    id: g.id as string,
    name: g.name as string,
    memberIds: (memberRows ?? [])
      .filter((m) => m.group_id === g.id)
      .map((m) => m.user_id as string),
  }));

  const canManage = profile.role === "owner" || profile.role === "admin";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight text-navy-950">
          Grupės
        </h1>
        <p className="mt-1 text-sm text-navy-950/60">
          Komandos, kurioms galima priskirti užduotis iš karto.
        </p>
      </div>

      <GroupsManager
        groups={groups}
        allMembers={allMembers ?? []}
        canManage={canManage}
      />
    </div>
  );
}
