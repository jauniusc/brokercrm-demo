-- Coordinates for the "all listings on a map" view. Filled in from the
-- address search when a listing is created/edited; older listings will be
-- null here until re-saved (or backfilled separately).
alter table listings add column if not exists lat double precision;
alter table listings add column if not exists lon double precision;
