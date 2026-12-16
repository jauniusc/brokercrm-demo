-- The 8-year retention block was meant to enforce a legal keep-period, but
-- it only guarded the DELETE — nothing stopped a creator/editor from first
-- rewriting listings.created_at (allowed by the ordinary update policy)
-- and then deleting right away, so the rule was trivially bypassable and
-- gave a false sense of protection. Removed system-wide; real protection
-- for photos/documents now comes from the trash mechanism added in
-- 20261010010000 instead of a bypassable time lock.

drop trigger if exists listings_enforce_retention on public.listings;
drop function if exists public.enforce_listing_retention();

-- The listing-documents delete policy is redefined without the retention
-- check in 20261010010000 (which also drops listing_retention_over).
