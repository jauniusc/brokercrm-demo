-- Partner/recommendations directory (external specialists a broker refers
-- clients to), a simple 1-5 rating system for them, and a per-listing
-- service checklist (the 8 categories the user specified) that can each be
-- assigned to a partner from the directory.
create table public.partners (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  name text not null,
  category text not null,
  phone text,
  email text,
  company text,
  notes text,
  created_at timestamptz not null default now()
);

create table public.partner_reviews (
  id uuid primary key default gen_random_uuid(),
  partner_id uuid not null references public.partners (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  rating smallint not null check (rating between 1 and 5),
  comment text,
  created_at timestamptz not null default now()
);

create table public.listing_service_items (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  category text not null,
  item text not null,
  done boolean not null default false,
  partner_id uuid references public.partners (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (listing_id, category, item)
);

alter table public.partners enable row level security;
alter table public.partner_reviews enable row level security;
alter table public.listing_service_items enable row level security;

create policy "Platform admins manage all partners"
on public.partners for all
using (public.is_platform_admin())
with check (public.is_platform_admin());

create policy "Members manage partners in their organization"
on public.partners for all
using (org_id = public.current_org_id())
with check (org_id = public.current_org_id());

create policy "Platform admins manage all partner reviews"
on public.partner_reviews for all
using (public.is_platform_admin())
with check (public.is_platform_admin());

create policy "Members manage partner reviews in their organization"
on public.partner_reviews for all
using (org_id = public.current_org_id())
with check (org_id = public.current_org_id());

create policy "Platform admins manage all listing service items"
on public.listing_service_items for all
using (public.is_platform_admin())
with check (public.is_platform_admin());

create policy "Members manage listing service items in their organization"
on public.listing_service_items for all
using (org_id = public.current_org_id())
with check (org_id = public.current_org_id());
