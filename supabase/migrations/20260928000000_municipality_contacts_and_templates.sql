-- Per-municipality contacts (where to send an official request) and a
-- shared library of request ("prašymas") templates that can be sent to
-- any of them.
create table public.municipality_contacts (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  municipality text not null,
  department text,
  contact_name text,
  email text,
  phone text,
  notes text,
  created_at timestamptz not null default now()
);

create index municipality_contacts_municipality_idx on public.municipality_contacts (org_id, municipality);

create table public.request_templates (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  title text not null,
  body text not null,
  created_at timestamptz not null default now()
);

alter table public.municipality_contacts enable row level security;
alter table public.request_templates enable row level security;

create policy "Platform admins manage all municipality contacts"
on public.municipality_contacts for all
using (public.is_platform_admin())
with check (public.is_platform_admin());

create policy "Members manage municipality contacts in their organization"
on public.municipality_contacts for all
using (org_id = public.current_org_id())
with check (org_id = public.current_org_id());

create policy "Platform admins manage all request templates"
on public.request_templates for all
using (public.is_platform_admin())
with check (public.is_platform_admin());

create policy "Members manage request templates in their organization"
on public.request_templates for all
using (org_id = public.current_org_id())
with check (org_id = public.current_org_id());
