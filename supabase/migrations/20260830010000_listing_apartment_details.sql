-- Extra apartment-specific attributes.

create type public.building_type as enum ('block', 'brick', 'monolithic', 'frame', 'wood', 'other');
create type public.heating_type as enum ('central', 'central_collector', 'gas', 'electric', 'solid_fuel', 'other');
create type public.finishing_status as enum ('finished', 'partial', 'unfinished');
create type public.window_orientation as enum (
  'north', 'south', 'east', 'west',
  'northeast', 'northwest', 'southeast', 'southwest'
);

alter table public.listings
  add column house_number text,
  add column apartment_number text,
  add column floors_total smallint,
  add column year_built smallint,
  add column building_type public.building_type,
  add column heating_type public.heating_type,
  add column finishing_status public.finishing_status,
  add column window_orientation public.window_orientation;
