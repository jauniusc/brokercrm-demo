-- An account can now belong to several organizations at once. Each
-- membership (with its own role per organization) lives in org_memberships;
-- profiles.org_id/role stay as denormalized pointers to whichever
-- organization the account is *currently* working in, so every existing
-- RLS policy and query built around current_org_id() keeps working
-- unchanged. Switching orgs just repoints that pointer.

create table public.org_memberships (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  role public.org_role,
  created_at timestamptz not null default now(),
  unique (user_id, org_id)
);

-- Backfill from the existing single-org assignments.
insert into public.org_memberships (user_id, org_id, role)
select id, org_id, role from public.profiles
where org_id is not null
on conflict (user_id, org_id) do nothing;

alter table public.org_memberships enable row level security;

create policy "Platform admins manage all memberships"
on public.org_memberships for all
using (public.is_platform_admin())
with check (public.is_platform_admin());

create policy "Users view their own memberships"
on public.org_memberships for select
using (user_id = auth.uid());

-- Lets a signed-in user switch which of their organizations is "active"
-- (i.e. which one public.current_org_id() resolves to), without granting a
-- broad UPDATE policy on profiles that could be abused to change other
-- columns (like is_platform_admin).
create or replace function public.switch_active_organization(target_org_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  membership public.org_memberships%rowtype;
begin
  select * into membership
  from public.org_memberships
  where user_id = auth.uid() and org_id = target_org_id;

  if not found then
    raise exception 'Not a member of this organization';
  end if;

  update public.profiles
  set org_id = target_org_id, role = membership.role
  where id = auth.uid();
end;
$$;

grant execute on function public.switch_active_organization(uuid) to authenticated;
