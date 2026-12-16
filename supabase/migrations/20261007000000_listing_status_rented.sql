-- Rent deals get their own listing status instead of reusing "sold".
-- Kept in its own migration: a new enum value can't be used in the same
-- transaction that adds it.
alter type public.listing_status add value if not exists 'rented';
