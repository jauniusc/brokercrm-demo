-- Extend existing enums with additional options.
alter type public.building_type add value 'log';
alter type public.building_type add value 'panel';

alter type public.finishing_status add value 'under_construction';
alter type public.finishing_status add value 'foundation';

alter type public.heating_type add value 'liquid_fuel';
alter type public.heating_type add value 'geothermal';
alter type public.heating_type add value 'aerothermal';
alter type public.heating_type add value 'solar';
