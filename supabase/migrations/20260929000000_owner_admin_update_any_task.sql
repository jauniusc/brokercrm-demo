-- "Creators update their tasks" only ever let the task's own creator save
-- an edit — an owner/admin (or anyone else) touching a task they didn't
-- personally create silently no-opped (0 rows updated, no error), which
-- surfaced as a hard crash once application code started relying on the
-- updated row coming back (PGRST116 "cannot coerce to single object").
-- Widen both USING and CHECK to also allow owner/admin, consistent with
-- how they already bypass the reassignment restriction below.
drop policy if exists "Creators update their tasks" on public.tasks;

create policy "Creators and owners update tasks"
on public.tasks for update
using (
  org_id = public.current_org_id()
  and (
    created_by = auth.uid()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.org_id = public.current_org_id() and p.role in ('owner', 'admin')
    )
  )
)
with check (
  org_id = public.current_org_id()
  and (
    created_by = auth.uid()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.org_id = public.current_org_id() and p.role in ('owner', 'admin')
    )
  )
  and (
    assigned_to is null
    or not exists (
      select 1 from unnest(assigned_to) as uid
      where not exists (
        select 1 from public.profiles p
        where p.id = uid and p.org_id = public.current_org_id()
      )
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
    shared_with is null
    or not exists (
      select 1 from unnest(shared_with) as uid
      where not exists (
        select 1 from public.profiles p
        where p.id = uid and p.org_id = public.current_org_id()
      )
    )
  )
  and (
    (assigned_to = array[auth.uid()] and assigned_group_id is null)
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.org_id = public.current_org_id() and p.role in ('owner', 'admin')
    )
  )
);
