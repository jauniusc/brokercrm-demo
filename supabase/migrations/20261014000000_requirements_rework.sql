-- Klientų poreikiai, reworked: a real property category instead of one free
-- "Pirkėjo poreikis" line, a proper place (country / city / district /
-- street), how urgent it is and by when, a comment — and a way to close one
-- off when the object is actually found, with the commission it brought.
--
-- Safe to apply in any order and to re-apply.

alter table public.buyer_requirements
  -- One of the seven main categories, plus whatever sub-choices it offers.
  add column if not exists property_main text,
  add column if not exists property_subtypes text[],
  add column if not exists country text,
  add column if not exists city text,
  add column if not exists district text,
  add column if not exists street text,
  add column if not exists comment text,
  -- How soon they need it, and the window they are looking within.
  add column if not exists urgency text,
  add column if not exists period_from date,
  add column if not exists period_to date,
  -- Filled in when the requirement is closed as "found".
  add column if not exists matched_listing_id uuid references public.listings (id) on delete set null,
  add column if not exists commission_amount numeric,
  add column if not exists closed_at timestamptz;

-- Energy class was never used on a requirement — it belongs to the object.
alter table public.buyer_requirements drop column if exists energy_class;

alter table public.buyer_requirements drop constraint if exists buyer_requirements_urgency_check;
alter table public.buyer_requirements
  add constraint buyer_requirements_urgency_check
  check (urgency is null or urgency in ('low', 'normal', 'high', 'urgent'));

-- "found" joins active/archived: the object was found and the deal closed.
alter table public.buyer_requirements drop constraint if exists buyer_requirements_status_check;
alter table public.buyer_requirements
  add constraint buyer_requirements_status_check
  check (status in ('active', 'archived', 'found'));

-- Money and size can never be negative. NOT VALID so an odd legacy row
-- doesn't block the migration; every new write is checked.
do $requirement_ranges$
declare
  col text;
begin
  foreach col in array array['area_min', 'area_max', 'price_min', 'price_max', 'commission_amount']
  loop
    execute format(
      'alter table public.buyer_requirements drop constraint if exists buyer_requirements_%s_nonneg',
      col
    );
    execute format(
      'alter table public.buyer_requirements add constraint buyer_requirements_%s_nonneg check (%I is null or %I >= 0) not valid',
      col, col, col
    );
  end loop;
end
$requirement_ranges$;

-- An object records who bought it and which requirement that answered, so
-- marking a sale can close both sides at once.
alter table public.listings
  add column if not exists sold_to_client_id uuid references public.clients (id) on delete set null,
  add column if not exists sold_requirement_id uuid references public.buyer_requirements (id) on delete set null,
  add column if not exists sold_commission numeric,
  add column if not exists sold_at timestamptz;

alter table public.listings drop constraint if exists listings_sold_commission_nonneg;
alter table public.listings
  add constraint listings_sold_commission_nonneg
  check (sold_commission is null or sold_commission >= 0) not valid;

create index if not exists buyer_requirements_status_idx
  on public.buyer_requirements (org_id, status);
