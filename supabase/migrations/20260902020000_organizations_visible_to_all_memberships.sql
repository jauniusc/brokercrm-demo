-- The old "Members can view their own organization" policy only allowed
-- seeing the organization matching current_org_id() — i.e. only whichever
-- org is currently active. That was fine back when an account could only
-- ever belong to one organization, but now that an account can hold
-- several memberships, a user must be able to see the *name* of every
-- organization they belong to (not just the active one), otherwise any
-- query that joins organizations from org_memberships silently drops the
-- rows for non-active orgs (this broke the "switch organization" picker).

drop policy "Members can view their own organization" on public.organizations;

create policy "Members view organizations they belong to"
on public.organizations for select
using (
  exists (
    select 1 from public.org_memberships m
    where m.user_id = auth.uid() and m.org_id = organizations.id
  )
);
