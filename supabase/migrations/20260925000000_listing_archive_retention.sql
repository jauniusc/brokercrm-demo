-- Lithuanian law requires an archived listing (and its documents) to be
-- kept for 8 years. Track when a listing was archived so deletion can be
-- blocked until that period has elapsed.
alter table public.listings add column archived_at timestamptz;
