-- Kas jau pritaikyta duomenų bazėje. Paleisk šitą pirma — pamatysi, kurių
-- migracijų dar reikia.
select 'activity_log lentelė' as ka,
       case when to_regclass('public.activity_log') is null then 'trūksta' else 'yra' end as bukle
union all
select 'log_activity() funkcija',
       case when exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                         where n.nspname = 'public' and p.proname = 'log_activity')
            then 'yra' else 'trūksta' end
union all
select 'leads lentelė (turi būti ištrinta)',
       case when to_regclass('public.leads') is null then 'ištrinta' else 'dar yra' end
union all
select 'tasks.tags (turi būti numesta)',
       case when exists (select 1 from information_schema.columns
                         where table_schema='public' and table_name='tasks' and column_name='tags')
            then 'dar yra' else 'numesta' end
union all
select 'tasks.reminder_minutes',
       case when exists (select 1 from information_schema.columns
                         where table_schema='public' and table_name='tasks' and column_name='reminder_minutes')
            then 'yra' else 'trūksta' end
union all
select 'tasks.location',
       case when exists (select 1 from information_schema.columns
                         where table_schema='public' and table_name='tasks' and column_name='location')
            then 'yra' else 'trūksta' end
union all
select 'clients.photo_path',
       case when exists (select 1 from information_schema.columns
                         where table_schema='public' and table_name='clients' and column_name='photo_path')
            then 'yra' else 'trūksta' end
union all
select 'clients.listing_ids',
       case when exists (select 1 from information_schema.columns
                         where table_schema='public' and table_name='clients' and column_name='listing_ids')
            then 'yra' else 'trūksta' end
union all
select 'contact_groups lentelė',
       case when to_regclass('public.contact_groups') is null then 'trūksta' else 'yra' end
union all
select 'contact-photos bucket',
       case when exists (select 1 from storage.buckets where id = 'contact-photos')
            then 'yra' else 'trūksta' end
union all
select 'buyer_requirements.property_main',
       case when exists (select 1 from information_schema.columns
                         where table_schema='public' and table_name='buyer_requirements'
                           and column_name='property_main')
            then 'yra' else 'trūksta' end
union all
select 'buyer_requirements.urgency',
       case when exists (select 1 from information_schema.columns
                         where table_schema='public' and table_name='buyer_requirements'
                           and column_name='urgency')
            then 'yra' else 'trūksta' end
union all
select 'buyer_requirements.energy_class (turi būti numesta)',
       case when exists (select 1 from information_schema.columns
                         where table_schema='public' and table_name='buyer_requirements'
                           and column_name='energy_class')
            then 'dar yra' else 'numesta' end
union all
select 'listings.sold_to_client_id',
       case when exists (select 1 from information_schema.columns
                         where table_schema='public' and table_name='listings'
                           and column_name='sold_to_client_id')
            then 'yra' else 'trūksta' end
union all
select 'listing_document_links lentelė',
       case when to_regclass('public.listing_document_links') is null then 'trūksta' else 'yra' end
union all
select 'can_view_activity_entry() (žurnalo privatumas)',
       case when exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                         where n.nspname = 'public' and p.proname = 'can_view_activity_entry')
            then 'yra' else 'trūksta' end
union all
select 'can_edit_contact_photo() (kontaktų nuotraukų teisės)',
       case when exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
                         where n.nspname = 'public' and p.proname = 'can_edit_contact_photo')
            then 'yra' else 'trūksta' end
union all
select 'listings_price_nonnegative (duomenų patikra)',
       case when exists (select 1 from pg_constraint where conname = 'listings_price_nonnegative')
            then 'yra' else 'trūksta' end
union all
select 'clients_org_created_idx (indeksai)',
       case when to_regclass('public.clients_org_created_idx') is null then 'trūksta' else 'yra' end
union all
select 'password_reset_requests lentelė',
       case when to_regclass('public.password_reset_requests') is null then 'trūksta' else 'yra' end
union all
select 'kontaktų komentarų gijos perkeltos į komentarą (20261018000000)',
       case when exists (
         select 1 from public.comments c
         join public.clients cl on cl.id = public.try_uuid(c.entity_id)
         where c.entity_type = 'client' and position(c.body in coalesce(cl.comment, '')) = 0
       ) then 'dar ne' else 'taip' end
union all
select 'tasks.completed_at (užduočių archyvas)',
       case when exists (select 1 from information_schema.columns
                         where table_schema='public' and table_name='tasks' and column_name='completed_at')
            then 'yra' else 'trūksta' end;
