-- Real estate listings ("skelbimai"), scoped to an organization.

create type public.listing_property_type as enum ('apartment', 'house', 'land', 'commercial');
create type public.listing_status as enum ('active', 'reserved', 'sold');

create table public.listings (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  title text not null,
  description text,
  address text,
  property_type public.listing_property_type not null default 'apartment',
  status public.listing_status not null default 'active',
  price numeric(12, 2),
  area_sqm numeric(8, 2),
  rooms smallint,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

create trigger listings_set_updated_at
before update on public.listings
for each row execute function public.set_updated_at();

alter table public.listings enable row level security;

create policy "Platform admins manage all listings"
on public.listings for all
using (public.is_platform_admin())
with check (public.is_platform_admin());

create policy "Members manage listings in their organization"
on public.listings for all
using (org_id = public.current_org_id())
with check (org_id = public.current_org_id());
