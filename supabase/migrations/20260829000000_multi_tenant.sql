-- Multi-tenant foundation: organizations, profiles (org membership + role),
-- projects, and a platform-admin flag for the CRM owner.

create extension if not exists pgcrypto;

-- Fixed set of in-organization roles. Extend with `alter type public.org_role add value '...'`.
create type public.org_role as enum ('owner', 'admin', 'agent');

create table public.organizations (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now()
);

-- One row per auth user. org_id is a plain column (not a join table) because
-- an account belongs to at most one organization by design.
create table public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  org_id uuid references public.organizations (id) on delete set null,
  role public.org_role,
  is_platform_admin boolean not null default false,
  created_at timestamptz not null default now()
);

create table public.projects (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  name text not null,
  created_at timestamptz not null default now()
);

-- Keep a profile row in sync with auth.users for every account.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email)
  values (new.id, new.email)
  on conflict (id) do update set email = excluded.email;
  return new;
end;
$$;

create trigger on_auth_user_created
after insert on auth.users
for each row execute function public.handle_new_user();

-- Backfill profiles for accounts that already existed before this migration.
insert into public.profiles (id, email)
select id, email from auth.users
on conflict (id) do nothing;

-- The platform administrator is granted by hand, never by a hard-coded
-- address in a migration:
--   update public.profiles set is_platform_admin = true where email = '<you>';

-- Helper functions (security definer to avoid RLS recursion on profiles).
create or replace function public.is_platform_admin()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select coalesce((select is_platform_admin from public.profiles where id = auth.uid()), false);
$$;

create or replace function public.current_org_id()
returns uuid
language sql
security definer
stable
set search_path = public
as $$
  select org_id from public.profiles where id = auth.uid();
$$;

alter table public.organizations enable row level security;
alter table public.profiles enable row level security;
alter table public.projects enable row level security;

-- organizations
create policy "Platform admins manage all organizations"
on public.organizations for all
using (public.is_platform_admin())
with check (public.is_platform_admin());

create policy "Members can view their own organization"
on public.organizations for select
using (id = public.current_org_id());

-- profiles
create policy "Platform admins manage all profiles"
on public.profiles for all
using (public.is_platform_admin())
with check (public.is_platform_admin());

create policy "Users can view their own profile"
on public.profiles for select
using (id = auth.uid());

create policy "Members can view colleagues in their organization"
on public.profiles for select
using (org_id is not null and org_id = public.current_org_id());

-- projects
create policy "Platform admins manage all projects"
on public.projects for all
using (public.is_platform_admin())
with check (public.is_platform_admin());

create policy "Members manage projects in their organization"
on public.projects for all
using (org_id = public.current_org_id())
with check (org_id = public.current_org_id());
