-- A document slot can hold a Google Drive link instead of (or as well as) an
-- uploaded file, so the agency doesn't have to keep every paper itself.
--
-- The CRM can't see or change who Google lets open a file — that is set in
-- Drive. What it can do is keep the link itself from leaking: only people
-- who may edit the object (its broker, the editors they granted, the
-- agency owner) can read, add or remove its links, exactly like its files.
--
-- Safe to apply in any order and to re-apply.

create table if not exists public.listing_document_links (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  category text not null,
  url text not null,
  label text,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  -- Only Google Drive / Docs addresses: a link field that took any URL
  -- would be an easy way to plant something else behind a document name.
  constraint listing_document_links_url_check
    check (url ~ '^https://(drive|docs)\.google\.com/' and char_length(url) <= 2000),
  constraint listing_document_links_label_check
    check (label is null or char_length(label) <= 200),
  constraint listing_document_links_category_check
    check (category ~ '^[a-z_]{1,60}$')
);

create index if not exists listing_document_links_listing_idx
  on public.listing_document_links (listing_id);

alter table public.listing_document_links enable row level security;

drop policy if exists "Listing editors read document links" on public.listing_document_links;
create policy "Listing editors read document links"
on public.listing_document_links for select
using (org_id = public.current_org_id() and public.can_edit_listing(listing_id));

drop policy if exists "Listing editors add document links" on public.listing_document_links;
create policy "Listing editors add document links"
on public.listing_document_links for insert
with check (
  org_id = public.current_org_id()
  and public.can_edit_listing(listing_id)
  and created_by = auth.uid()
);

drop policy if exists "Listing editors remove document links" on public.listing_document_links;
create policy "Listing editors remove document links"
on public.listing_document_links for delete
using (org_id = public.current_org_id() and public.can_edit_listing(listing_id));

-- No update policy: a wrong link is removed and added again, which leaves
-- both steps in the activity log.

do $listing_document_links_log$
begin
  if exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'log_activity'
  ) then
    drop trigger if exists listing_document_links_activity_log on public.listing_document_links;
    create trigger listing_document_links_activity_log
    after insert or delete on public.listing_document_links
    for each row execute function public.log_activity('listing_document_link', 'category', 'label');
  end if;
end
$listing_document_links_log$;
