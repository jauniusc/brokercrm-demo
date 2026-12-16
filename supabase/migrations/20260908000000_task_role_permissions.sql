-- Role-based task permissions:
--   * owner   — can see every task in the org (to browse any broker's
--               calendar), and can assign a task to anyone.
--   * admin   — can assign a task to anyone, but only sees tasks they
--               created or are assigned to (already true via created_by).
--   * agent   — can only create tasks assigned to themselves; visibility
--               stays limited to their own tasks (already true).
drop policy if exists "Members view tasks they created or are assigned to" on public.tasks;

create policy "Members view their own tasks, owners view all org tasks"
on public.tasks for select
using (
  org_id = public.current_org_id()
  and (
    created_by = auth.uid()
    or assigned_to = auth.uid()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.org_id = public.current_org_id()
        and p.role = 'owner'
    )
  )
);

drop policy if exists "Members create tasks in their organization" on public.tasks;

create policy "Members create tasks in their organization"
on public.tasks for insert
with check (
  org_id = public.current_org_id()
  and created_by = auth.uid()
  and exists (
    select 1 from public.profiles p
    where p.id = assigned_to and p.org_id = public.current_org_id()
  )
  and (
    assigned_to = auth.uid()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.org_id = public.current_org_id()
        and p.role in ('owner', 'admin')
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
    assigned_to = auth.uid()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid()
        and p.org_id = public.current_org_id()
        and p.role in ('owner', 'admin')
    )
  )
);
