-- Local CRM calendar. A task is created by one broker and assigned to
-- exactly one broker (could be the creator themself); only the creator and
-- the assignee can see it — same private-by-default model as clients.

create table public.tasks (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  created_by uuid not null references auth.users (id) on delete cascade,
  assigned_to uuid not null references auth.users (id) on delete cascade,

  title text not null,
  description text,
  start_time timestamptz not null,
  end_time timestamptz,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger tasks_set_updated_at
before update on public.tasks
for each row execute function public.set_updated_at();

alter table public.tasks enable row level security;

create policy "Platform admins manage all tasks"
on public.tasks for all
using (public.is_platform_admin())
with check (public.is_platform_admin());

create policy "Members view tasks they created or are assigned to"
on public.tasks for select
using (
  org_id = public.current_org_id()
  and (created_by = auth.uid() or assigned_to = auth.uid())
);

create policy "Members create tasks in their organization"
on public.tasks for insert
with check (
  org_id = public.current_org_id()
  and created_by = auth.uid()
  and exists (
    select 1 from public.profiles p
    where p.id = assigned_to and p.org_id = public.current_org_id()
  )
);

create policy "Creators update their tasks"
on public.tasks for update
using (org_id = public.current_org_id() and created_by = auth.uid())
with check (org_id = public.current_org_id() and created_by = auth.uid());

create policy "Creators delete their tasks"
on public.tasks for delete
using (org_id = public.current_org_id() and created_by = auth.uid());

create index tasks_org_id_idx on public.tasks (org_id);
create index tasks_assigned_to_idx on public.tasks (assigned_to);
create index tasks_start_time_idx on public.tasks (start_time);
