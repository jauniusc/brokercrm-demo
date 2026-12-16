import { createClient } from "@/lib/supabase/server";

type SupabaseServerClient = Awaited<ReturnType<typeof createClient>>;

export type OrgMember = {
  id: string;
  email: string;
  full_name: string | null;
  avatar_url: string | null;
};

type MembershipRow = { profiles: OrgMember | null };

// Same as getOrgMembers but includes the current user — for places that
// need to resolve "who created this" for any org member, not just the ones
// selectable in an assignment dropdown.
//
// Built from org_memberships rather than profiles.org_id: profiles.org_id is
// only the organization someone currently has active, so a member of two
// agencies used to vanish from the other agency's pickers and names.
export async function getAllOrgMembers(
  supabase: SupabaseServerClient,
  orgId: string,
): Promise<OrgMember[]> {
  const { data } = await supabase
    .from("org_memberships")
    .select("profiles ( id, email, full_name, avatar_url )")
    .eq("org_id", orgId);

  return ((data ?? []) as unknown as MembershipRow[])
    .map((row) => row.profiles)
    .filter((member): member is OrgMember => member !== null)
    .sort((a, b) => (a.email ?? "").localeCompare(b.email ?? ""));
}

export async function getOrgMembers(
  supabase: SupabaseServerClient,
  orgId: string,
  excludeUserId: string,
): Promise<OrgMember[]> {
  const members = await getAllOrgMembers(supabase, orgId);
  return members.filter((member) => member.id !== excludeUserId);
}
