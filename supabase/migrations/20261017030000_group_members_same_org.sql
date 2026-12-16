-- An owner or admin could put anyone into one of their task groups —
-- including a user of another agency, since only the group was checked,
-- not the person being added. A group member now has to belong to the
-- group's organization too (the same rule clients.shared_with follows).
--
-- Safe to apply in any order after 20261006000000 and to re-apply.

drop policy if exists "Owners and admins manage group memberships in their org" on public.group_members;
create policy "Owners and admins manage group memberships in their org"
on public.group_members for all
using (
  exists (
    select 1 from public.groups g
    where g.id = group_members.group_id
      and g.org_id = public.current_org_id()
  )
  and public.current_org_role() in ('owner', 'admin')
)
with check (
  exists (
    select 1 from public.groups g
    where g.id = group_members.group_id
      and g.org_id = public.current_org_id()
  )
  and public.current_org_role() in ('owner', 'admin')
  and public.is_current_org_member(group_members.user_id)
);
