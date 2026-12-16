-- Two features: (1) a task can be assigned to more than one person at
-- once — assigned_to becomes an array instead of a single uuid; (2) tasks
-- are tagged as "trumpalaikė" (short-term) or "ilgalaikė" (long-term).

alter table public.tasks
  add column if not exists term text not null default 'short'
  check (term in ('short', 'long'));

-- Every policy referencing assigned_to must be dropped before its column
-- type can change — Postgres won't alter a column a policy depends on.
drop policy if exists "Members view their own or group tasks, owners view all" on public.tasks;
drop policy if exists "Members create tasks in their organization" on public.tasks;
drop policy if exists "Creators update their tasks" on public.tasks;

-- Convert assigned_to: uuid -> uuid[]. Existing single values become
-- one-element arrays; the XOR-with-group constraint is re-expressed in
-- terms of "array is non-empty" instead of "is not null". A plain foreign
-- key can't target a scalar column from an array, so membership is now
-- enforced entirely by the RLS policies below instead.
alter table public.tasks drop constraint if exists tasks_assignee_xor;
alter table public.tasks drop constraint if exists tasks_assigned_to_fkey;

alter table public.tasks
  alter column assigned_to type uuid[]
  using (case when assigned_to is null then null else array[assigned_to] end);

alter table public.tasks
  add constraint tasks_assignee_xor check (
    (assigned_to is not null and coalesce(array_length(assigned_to, 1), 0) > 0 and assigned_group_id is null)
    or ((assigned_to is null or coalesce(array_length(assigned_to, 1), 0) = 0) and assigned_group_id is not null)
  );

-- Re-point every RLS policy that referenced "assigned_to = X" (single
-- value) at the array-aware equivalent.
drop policy if exists "Members view their own or group tasks, owners view all" on public.tasks;

create policy "Members view their own or group tasks, owners view all"
on public.tasks for select
using (
  org_id = public.current_org_id()
  and (
    created_by = auth.uid()
    or auth.uid() = any(assigned_to)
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
    (assigned_to = array[auth.uid()] and assigned_group_id is null)
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.org_id = public.current_org_id() and p.role in ('owner', 'admin')
    )
  )
);
