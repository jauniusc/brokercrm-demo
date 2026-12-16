-- "Sandoriai" (deals/transactions) — recorded when a listing actually
-- sells, capturing the real numbers (final price, commission, costs) that
-- the listing's own asking price never shows. Visible org-wide (like
-- listings), but only the creator can edit/delete their own deal record.
create table public.deals (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  listing_id uuid references public.listings (id) on delete set null,
  client_id uuid references public.clients (id) on delete set null,
  created_by uuid references auth.users (id) on delete set null,

  final_price numeric,
  commission_amount numeric,
  investment_amount numeric,
  admin_fee_amount numeric,
  expenses_amount numeric,

  deal_date date not null default current_date,
  notes text,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger deals_set_updated_at
before update on public.deals
for each row execute function public.set_updated_at();

alter table public.deals enable row level security;

create policy "Platform admins manage all deals"
on public.deals for all
using (public.is_platform_admin())
with check (public.is_platform_admin());

create policy "Members view deals in their organization"
on public.deals for select
using (org_id = public.current_org_id());

create policy "Members create deals in their organization"
on public.deals for insert
with check (org_id = public.current_org_id() and created_by = auth.uid());

create policy "Members update their own deals"
on public.deals for update
using (org_id = public.current_org_id() and created_by = auth.uid())
with check (org_id = public.current_org_id() and created_by = auth.uid());

create policy "Members delete their own deals"
on public.deals for delete
using (org_id = public.current_org_id() and created_by = auth.uid());

create index deals_org_id_idx on public.deals (org_id);
create index deals_listing_id_idx on public.deals (listing_id);
