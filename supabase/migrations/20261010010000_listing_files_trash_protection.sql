-- Photos and documents are no longer permanently removed on delete: the app
-- now moves the object to a "<org>/<listing>/_trash/..." path within the
-- same bucket (see deleteListingImage/deleteListingDocument in
-- src/app/dashboard/listings/actions.ts) instead of calling storage.remove.
-- That move only needs the existing "update" policy (already used by
-- reorderListingImages), so any editor can still soft-delete.
--
-- What changes here is permanent removal: a real DELETE against storage is
-- now restricted to objects already inside a _trash/ folder, and only to
-- the agency owner or a platform admin — closing the "any editor can
-- permanently destroy every photo/document, any time" gap the old
-- retention trigger only pretended to cover for documents (and never
-- covered for photos at all).

create or replace function public.is_trashed_path(p_name text)
returns boolean
language sql
immutable
as $$
  select p_name like '%/_trash/%';
$$;

-- ---------------------------------------------------------------------------
-- Listing images
-- ---------------------------------------------------------------------------

drop policy if exists "Listing editors delete listing images" on storage.objects;

create policy "Owner purges trashed listing images"
on storage.objects for delete
using (
  bucket_id = 'listing-images'
  and (storage.foldername(name))[1] = public.current_org_id()::text
  and public.is_trashed_path(name)
  and (public.current_org_role() = 'owner' or public.is_platform_admin())
);

-- ---------------------------------------------------------------------------
-- Listing documents
-- ---------------------------------------------------------------------------

drop policy if exists "Listing editors delete documents after retention" on storage.objects;
drop function if exists public.listing_retention_over(uuid);

create policy "Owner purges trashed listing documents"
on storage.objects for delete
using (
  bucket_id = 'listing-documents'
  and (storage.foldername(name))[1] = public.current_org_id()::text
  and public.is_trashed_path(name)
  and (public.current_org_role() = 'owner' or public.is_platform_admin())
);

-- Needed so the app can move() a document into/out of _trash/ — documents
-- previously had no update policy at all ("a newer version is uploaded as
-- a new file"), which blocked renames too. Content is still never
-- overwritten in place: the app only ever calls move(), never update().
create policy "Listing editors move listing documents"
on storage.objects for update
using (
  bucket_id = 'listing-documents'
  and (storage.foldername(name))[1] = public.current_org_id()::text
  and public.can_edit_listing(public.try_uuid((storage.foldername(name))[2]))
)
with check (
  bucket_id = 'listing-documents'
  and (storage.foldername(name))[1] = public.current_org_id()::text
  and public.can_edit_listing(public.try_uuid((storage.foldername(name))[2]))
);
