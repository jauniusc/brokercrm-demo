-- Client records ("Klientų užrašymas"). Each client is created by (and
-- private to) one broker by default; the creator can opt to share it with
-- the rest of the organization. Classification data (per interest group —
-- farmer, forester, residential buyer, developer, investor, business
-- buyer) varies a lot in shape and a client can belong to several groups
-- at once, so it's stored as JSONB keyed by group rather than as a wide
-- set of columns.

create table public.clients (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  is_shared boolean not null default false,

  client_types text[],

  first_name text,
  last_name text,
  phone text,
  email text,
  personal_code text,
  address text,
  company_name text,
  position text,

  comment text,

  groups text[],
  classification jsonb not null default '{}'::jsonb,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger clients_set_updated_at
before update on public.clients
for each row execute function public.set_updated_at();

alter table public.clients enable row level security;

create policy "Platform admins manage all clients"
on public.clients for all
using (public.is_platform_admin())
with check (public.is_platform_admin());

create policy "Members view their own or shared clients in their organization"
on public.clients for select
using (
  org_id = public.current_org_id()
  and (created_by = auth.uid() or is_shared)
);

create policy "Members create clients in their organization"
on public.clients for insert
with check (org_id = public.current_org_id() and created_by = auth.uid());

create policy "Members update their own clients"
on public.clients for update
using (org_id = public.current_org_id() and created_by = auth.uid())
with check (org_id = public.current_org_id() and created_by = auth.uid());

create policy "Members delete their own clients"
on public.clients for delete
using (org_id = public.current_org_id() and created_by = auth.uid());
