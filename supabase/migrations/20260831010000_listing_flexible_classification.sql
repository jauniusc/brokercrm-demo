-- Classification fields (building type, finishing, heating, energy class,
-- window orientation, subtype, deal type, and the tag arrays) become free
-- text instead of closed enums, so the UI can offer them as suggestions
-- while still accepting any custom value the user types. property_type and
-- status stay enums — the app's own logic branches on those.

alter table public.listings rename column apartment_subtype to subtype;

alter table public.listings
  alter column building_type type text using building_type::text,
  alter column finishing_status type text using finishing_status::text,
  alter column window_orientation type text using window_orientation::text,
  alter column energy_class type text using energy_class::text,
  alter column subtype type text using subtype::text,
  alter column deal_type type text using deal_type::text,
  alter column heating_types type text[] using heating_types::text[],
  alter column features type text[] using features::text[],
  alter column extra_rooms type text[] using extra_rooms::text[],
  alter column amenities type text[] using amenities::text[],
  alter column security_features type text[] using security_features::text[];

drop type public.building_type;
drop type public.finishing_status;
drop type public.window_orientation;
drop type public.energy_class;
drop type public.apartment_subtype;
drop type public.deal_type;
drop type public.heating_type;
drop type public.apartment_feature;
drop type public.apartment_extra_room;
drop type public.apartment_amenity;
drop type public.apartment_security;

-- New house-specific fields.
alter table public.listings
  add column land_area_ares numeric(8, 2),
  add column sold_without_land boolean,
  add column nearest_water_body text,
  add column water_distance_m integer,
  add column water_source text[],
  add column has_solar_panels boolean;
