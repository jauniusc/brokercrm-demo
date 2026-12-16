-- Money and sizes can't be negative. Client requirements got that rule in
-- 20261014000000 (an older row there still shows "nuo −0,07 m²"); listings
-- and deals never did, so an AI-filled or API-written row could store one.
--
-- NOT VALID: the rule applies to every row written from now on without
-- failing on an old row that already breaks it. Such rows can be fixed by
-- hand and the constraint validated later with
--   alter table … validate constraint …;
--
-- Safe to apply in any order and to re-apply.

do $integrity$
declare
  r record;
begin
  for r in
    select * from (values
      ('listings', 'listings_price_nonnegative', 'price is null or price >= 0'),
      ('listings', 'listings_area_nonnegative', 'area_sqm is null or area_sqm >= 0'),
      ('listings', 'listings_rooms_nonnegative', 'rooms is null or rooms >= 0'),
      ('listings', 'listings_floors_total_nonnegative', 'floors_total is null or floors_total >= 0'),
      ('listings', 'listings_land_area_nonnegative', 'land_area_ares is null or land_area_ares >= 0'),
      ('deals', 'deals_final_price_nonnegative', 'final_price is null or final_price >= 0'),
      ('comments', 'comments_body_length', 'char_length(body) <= 10000')
    ) as t(tbl, name, expr)
  loop
    if to_regclass('public.' || r.tbl) is not null
       and not exists (select 1 from pg_constraint where conname = r.name) then
      begin
        execute format('alter table public.%I add constraint %I check (%s) not valid', r.tbl, r.name, r.expr);
      exception when undefined_column then
        raise notice 'Skipped % — column missing on %', r.name, r.tbl;
      end;
    end if;
  end loop;
end
$integrity$;
