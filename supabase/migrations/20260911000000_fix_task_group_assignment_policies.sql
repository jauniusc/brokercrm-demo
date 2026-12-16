-- Corrective migration: 20260908000000 and 20260909000000 both create a
-- policy named "Members create tasks in their organization" (and another
-- both named "Creators update their tasks") on public.tasks. When applied
-- out of order, whichever ran last wins — and 20260908000000's version
-- doesn't know about assigned_group_id, so it rejects every group-assigned
-- insert/update with "new row violates row-level security policy" (its
-- check requires a matching profiles row for assigned_to, which is always
-- null for a group-assigned task). This re-applies the group-aware
-- versions from 20260909000000 unconditionally, so the end state is
-- correct no matter what order the earlier migrations actually ran in.

drop policy if exists "Members create tasks in their organization" on public.tasks;

create policy "Members create tasks in their organization"
on public.tasks for insert
with check (
  org_id = public.current_org_id()
  and created_by = auth.uid()
  and (
    assigned_to is null
    or exists (
      select 1 from public.profiles p
      where p.id = assigned_to and p.org_id = public.current_org_id()
    )
  )
  and (
    assigned_group_id is null
    or exists (
      select 1 from public.groups g
      where g.id = assigned_group_id and g.org_id = public.current_org_id()
    )
  )
  and (
    (assigned_to = auth.uid() and assigned_group_id is null)
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.org_id = public.current_org_id() and p.role in ('owner', 'admin')
    )
  )
);

drop policy if exists "Creators update their tasks" on public.tasks;

create policy "Creators update their tasks"
on public.tasks for update
using (org_id = public.current_org_id() and created_by = auth.uid())
with check (
  org_id = public.current_org_id()
  and created_by = auth.uid()
  and (
    assigned_to is null
    or exists (
      select 1 from public.profiles p
      where p.id = assigned_to and p.org_id = public.current_org_id()
    )
  )
  and (
    assigned_group_id is null
    or exists (
      select 1 from public.groups g
      where g.id = assigned_group_id and g.org_id = public.current_org_id()
    )
  )
  and (
    (assigned_to = auth.uid() and assigned_group_id is null)
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.org_id = public.current_org_id() and p.role in ('owner', 'admin')
    )
  )
);

-- Also drop the stale duplicate SELECT policy left over from
-- 20260908000000 (superseded by 20260909000000's group-aware version,
-- which is still present and covers everything this one did).
drop policy if exists "Members view their own tasks, owners view all org tasks" on public.tasks;
