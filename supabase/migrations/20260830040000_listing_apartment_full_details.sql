-- New enums for the extended apartment listing fields.

create type public.deal_type as enum ('sale', 'rent');
create type public.apartment_subtype as enum ('apartment', 'room', 'apartment_share');
create type public.energy_class as enum ('a_plus_plus', 'a_plus', 'a', 'b', 'c', 'd', 'e', 'f', 'g');

create type public.apartment_feature as enum (
  'separate_entrance',
  'high_ceilings',
  'attic_apartment',
  'multi_level',
  'separate_bathroom',
  'new_sewage',
  'new_wiring',
  'enclosed_yard',
  'internet_cable_tv',
  'kitchen_combined'
);

create type public.apartment_extra_room as enum (
  'storage_room',
  'balcony',
  'terrace',
  'basement',
  'sauna',
  'parking_spot',
  'attic',
  'walk_in_closet'
);

create type public.apartment_amenity as enum (
  'air_conditioning',
  'washing_machine',
  'furnished',
  'fridge',
  'heated_floors',
  'kitchen_set',
  'stove',
  'fireplace',
  'plastic_pipes',
  'dishwasher',
  'shower_cabin',
  'bathtub',
  'heat_recovery'
);

create type public.apartment_security as enum (
  'armored_door',
  'alarm',
  'coded_entrance',
  'lock',
  'cctv',
  'security_guard'
);

-- Heating becomes multi-select — replace the single-choice column with an array.
alter table public.listings drop column heating_type;
alter table public.listings add column heating_types public.heating_type[];

alter table public.listings
  add column deal_type public.deal_type,
  add column apartment_subtype public.apartment_subtype,
  add column energy_class public.energy_class,
  add column municipality text,
  add column settlement text,
  add column microdistrict text,
  add column street text,
  add column house_number_visible boolean not null default true,
  add column apartment_number_visible boolean not null default true,
  add column has_elevator boolean,
  add column is_renovated boolean,
  add column features public.apartment_feature[],
  add column extra_rooms public.apartment_extra_room[],
  add column amenities public.apartment_amenity[],
  add column security_features public.apartment_security[];
