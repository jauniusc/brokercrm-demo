-- Groups (teams) within an organization — lets a task be assigned to
-- everyone in a group at once instead of one person.
create table public.groups (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  name text not null,
  created_by uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now()
);

create table public.group_members (
  group_id uuid not null references public.groups (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  primary key (group_id, user_id)
);

alter table public.groups enable row level security;
alter table public.group_members enable row level security;

create policy "Platform admins manage all groups"
on public.groups for all
using (public.is_platform_admin())
with check (public.is_platform_admin());

create policy "Members view groups in their org"
on public.groups for select
using (org_id = public.current_org_id());

create policy "Owners and admins manage groups in their org"
on public.groups for all
using (
  org_id = public.current_org_id()
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.org_id = public.current_org_id() and p.role in ('owner', 'admin')
  )
)
with check (
  org_id = public.current_org_id()
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.org_id = public.current_org_id() and p.role in ('owner', 'admin')
  )
);

create policy "Platform admins manage all group members"
on public.group_members for all
using (public.is_platform_admin())
with check (public.is_platform_admin());

create policy "Members view group memberships in their org"
on public.group_members for select
using (
  exists (
    select 1 from public.groups g
    where g.id = group_members.group_id and g.org_id = public.current_org_id()
  )
);

create policy "Owners and admins manage group memberships in their org"
on public.group_members for all
using (
  exists (
    select 1 from public.groups g
    join public.profiles p on p.id = auth.uid()
    where g.id = group_members.group_id
      and g.org_id = public.current_org_id()
      and p.org_id = public.current_org_id()
      and p.role in ('owner', 'admin')
  )
)
with check (
  exists (
    select 1 from public.groups g
    join public.profiles p on p.id = auth.uid()
    where g.id = group_members.group_id
      and g.org_id = public.current_org_id()
      and p.org_id = public.current_org_id()
      and p.role in ('owner', 'admin')
  )
);

-- Tasks: allow assigning to a group instead of a person, support up to 5
-- levels of subtasks, and a free-text comment/description column.
alter table public.tasks
  alter column assigned_to drop not null,
  add column if not exists assigned_group_id uuid references public.groups (id) on delete set null,
  add column if not exists parent_task_id uuid references public.tasks (id) on delete cascade,
  add column if not exists description text;

alter table public.tasks
  add constraint tasks_assignee_xor check (
    (assigned_to is not null and assigned_group_id is null)
    or (assigned_to is null and assigned_group_id is not null)
  );

create index if not exists tasks_assigned_group_id_idx on public.tasks (assigned_group_id);
create index if not exists tasks_parent_task_id_idx on public.tasks (parent_task_id);

-- Visibility: also let group members see tasks assigned to their group.
drop policy if exists "Members view their own tasks, owners view all org tasks" on public.tasks;

create policy "Members view their own or group tasks, owners view all"
on public.tasks for select
using (
  org_id = public.current_org_id()
  and (
    created_by = auth.uid()
    or assigned_to = auth.uid()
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

-- Insert/update: a task can only be self-assigned by its creator unless the
-- creator is an owner/admin (who may assign to anyone, or to a group).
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
