-- Lets a task be explicitly shared (view-only) with people who aren't its
-- creator, an assignee, or in its assigned group — separate from
-- reassignment, which stays gated behind the existing owner/admin rules.
alter table public.tasks
  add column if not exists shared_with uuid[];

drop policy if exists "Members view their own or group tasks, owners view all" on public.tasks;

create policy "Members view their own, shared, or group tasks, owners view all"
on public.tasks for select
using (
  org_id = public.current_org_id()
  and (
    created_by = auth.uid()
    or auth.uid() = any(assigned_to)
    or auth.uid() = any(shared_with)
    or (
      assigned_group_id is not null
      and exists (
        select 1 from public.group_members gm
        where gm.group_id = tasks.assigned_group_id and gm.user_id = auth.uid()
      )
    )
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.org_id = public.current_org_id() and p.role = 'owner'
    )
  )
);

-- Sharing is set by the creator alongside everything else they can already
-- edit — extend the existing insert/update checks to also validate that
-- every shared_with id is a real org member.
drop policy if exists "Members create tasks in their organization" on public.tasks;

create policy "Members create tasks in their organization"
on public.tasks for insert
with check (
  org_id = public.current_org_id()
  and created_by = auth.uid()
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

drop policy if exists "Creators update their tasks" on public.tasks;

create policy "Creators update their tasks"
on public.tasks for update
using (org_id = public.current_org_id() and created_by = auth.uid())
with check (
  org_id = public.current_org_id()
  and created_by = auth.uid()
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
