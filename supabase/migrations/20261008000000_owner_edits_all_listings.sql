-- The agency owner can edit every listing in the organization: a departing
-- broker's listings stay, and someone still has to keep them up to date.
-- Admins and other brokers still need the creator (or the owner) to grant
-- them edit access through editor_ids.
--
-- can_edit_listing already backs the listing documents, service checklist
-- and deal-status rules, so redefining it covers those too; the listing row
-- and photo policies had the rule inlined and are recreated here.

create or replace function public.can_edit_listing(p_listing_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.listings l
    where l.id = p_listing_id
      and l.org_id = public.current_org_id()
      and (
        l.created_by = auth.uid()
        or auth.uid() = any (l.editor_ids)
        or public.current_org_role() = 'owner'
      )
  );
$$;

grant execute on function public.can_edit_listing(uuid) to authenticated;

drop policy if exists "Owners and editors update their listings" on public.listings;

create policy "Creators, editors and the agency owner update listings"
on public.listings for update
using (
  org_id = public.current_org_id()
  and (created_by = auth.uid() or auth.uid() = any (editor_ids) or public.current_org_role() = 'owner')
)
with check (
  org_id = public.current_org_id()
  and (created_by = auth.uid() or auth.uid() = any (editor_ids) or public.current_org_role() = 'owner')
);

drop policy if exists "Owners and editors add listing images" on storage.objects;
drop policy if exists "Owners and editors update listing images" on storage.objects;
drop policy if exists "Owners and editors delete listing images" on storage.objects;

create policy "Listing editors add listing images"
on storage.objects for insert
with check (
  bucket_id = 'listing-images'
  and (storage.foldername(name))[1] = public.current_org_id()::text
  and public.can_edit_listing(public.try_uuid((storage.foldername(name))[2]))
);

create policy "Listing editors update listing images"
on storage.objects for update
using (
  bucket_id = 'listing-images'
  and (storage.foldername(name))[1] = public.current_org_id()::text
  and public.can_edit_listing(public.try_uuid((storage.foldername(name))[2]))
);

create policy "Listing editors delete listing images"
on storage.objects for delete
using (
  bucket_id = 'listing-images'
  and (storage.foldername(name))[1] = public.current_org_id()::text
  and public.can_edit_listing(public.try_uuid((storage.foldername(name))[2]))
);
