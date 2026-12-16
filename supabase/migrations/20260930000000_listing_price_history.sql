-- Tracks price changes over a listing's lifetime, so the price trend can be
-- shown on the listing page instead of only the current value.
create table public.listing_price_history (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  price numeric,
  recorded_at timestamptz not null default now()
);

create index listing_price_history_listing_idx on public.listing_price_history (listing_id, recorded_at);

alter table public.listing_price_history enable row level security;

create policy "Platform admins manage all listing price history"
on public.listing_price_history for all
using (public.is_platform_admin())
with check (public.is_platform_admin());

create policy "Members manage listing price history in their organization"
on public.listing_price_history for all
using (org_id = public.current_org_id())
with check (org_id = public.current_org_id());
