-- Adds two listing statuses: "paused" (temporarily hidden/inactive without
-- being sold) and "archived" (removed from the main list, kept for record).
alter type public.listing_status add value if not exists 'paused';
alter type public.listing_status add value if not exists 'archived';
