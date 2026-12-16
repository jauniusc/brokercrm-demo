-- The "Užklausos" (leads) section is removed from the product: its pages,
-- server actions and activity-feed entries are gone in the same change.
-- The table had already been dropped from the live database by hand, so
-- this is a no-op there; it exists so a fresh environment — which replays
-- 20260924000000_leads.sql and 20261007010000_leads_catalogs_deals_rules.sql
-- — doesn't end up with a table and RPCs nothing reads.
drop function if exists public.update_lead_status(uuid, text);
drop function if exists public.mark_lead_converted(uuid, uuid);
drop table if exists public.leads cascade;
