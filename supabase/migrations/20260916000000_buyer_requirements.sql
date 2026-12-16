-- "Pirkėjo poreikiai" (buyer requirements) — what a client is looking to
-- buy or rent, so a broker can later match it against listings. Same
-- ownership/sharing model as clients: private to its creator unless
-- explicitly shared with the org.
create table public.buyer_requirements (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  client_id uuid references public.clients (id) on delete set null,
  is_shared boolean not null default false,

  title text not null,
  deal_type text not null default 'pirkimas' check (deal_type in ('pirkimas', 'nuoma')),
  property_type text,
  locations text,

  area_min numeric,
  area_max numeric,
  price_min numeric,
  price_max numeric,
  rooms text,
  heating text,
  energy_class text,
  finishing text,
  building_type text,

  status text not null default 'active' check (status in ('active', 'archived')),

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger buyer_requirements_set_updated_at
before update on public.buyer_requirements
for each row execute function public.set_updated_at();

alter table public.buyer_requirements enable row level security;

create policy "Platform admins manage all buyer requirements"
on public.buyer_requirements for all
using (public.is_platform_admin())
with check (public.is_platform_admin());

create policy "Members view their own or shared buyer requirements"
on public.buyer_requirements for select
using (
  org_id = public.current_org_id()
  and (created_by = auth.uid() or is_shared)
);

create policy "Members create buyer requirements in their organization"
on public.buyer_requirements for insert
with check (org_id = public.current_org_id() and created_by = auth.uid());

create policy "Members update their own buyer requirements"
on public.buyer_requirements for update
using (org_id = public.current_org_id() and created_by = auth.uid())
with check (org_id = public.current_org_id() and created_by = auth.uid());

create policy "Members delete their own buyer requirements"
on public.buyer_requirements for delete
using (org_id = public.current_org_id() and created_by = auth.uid());

create index buyer_requirements_org_id_idx on public.buyer_requirements (org_id);
create index buyer_requirements_client_id_idx on public.buyer_requirements (client_id);
