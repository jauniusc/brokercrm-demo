-- Demo data for the public showcase deployment. FAKE DATA ONLY.
--
-- Run by scripts/demo-reset.mjs after the demo accounts exist in auth.users.
-- It wipes the demo agency (every org table cascades from organizations)
-- and recreates it, with dates relative to now() so the calendar and the
-- "today" cards always have something in them.
--
-- Safety: refuses to run on a database that holds any other organization,
-- so it can't wipe a real agency even if pointed at production by mistake.

do $$
declare
  v_org constant uuid := 'd0000000-0000-4000-8000-000000000001';
  v_owner uuid;
  v_admin uuid;
  v_broker uuid;
  v_broker2 uuid;
  v_day date := current_date;

  l1 uuid := gen_random_uuid();
  l2 uuid := gen_random_uuid();
  l3 uuid := gen_random_uuid();
  l4 uuid := gen_random_uuid();
  l5 uuid := gen_random_uuid();
  l6 uuid := gen_random_uuid();
  l7 uuid := gen_random_uuid();
  l8 uuid := gen_random_uuid();

  c1 uuid := gen_random_uuid();
  c2 uuid := gen_random_uuid();
  c3 uuid := gen_random_uuid();
  c4 uuid := gen_random_uuid();
  c5 uuid := gen_random_uuid();
  c6 uuid := gen_random_uuid();
  c7 uuid := gen_random_uuid();
  c8 uuid := gen_random_uuid();
  c9 uuid := gen_random_uuid();
  c10 uuid := gen_random_uuid();

  p1 uuid := gen_random_uuid();
  p2 uuid := gen_random_uuid();
  p3 uuid := gen_random_uuid();
  p4 uuid := gen_random_uuid();

  r1 uuid := gen_random_uuid();
  r2 uuid := gen_random_uuid();
  r3 uuid := gen_random_uuid();

  g1 uuid := gen_random_uuid();
  t1 uuid := gen_random_uuid();
begin
  if exists (select 1 from public.organizations where id <> v_org) then
    raise exception 'Not a demo database: it holds organizations other than the demo agency. Nothing was changed.';
  end if;

  select id into v_owner from auth.users where email = 'savininkas@demo.example.com';
  select id into v_admin from auth.users where email = 'administratorius@demo.example.com';
  select id into v_broker from auth.users where email = 'brokeris@demo.example.com';
  select id into v_broker2 from auth.users where email = 'brokere@demo.example.com';

  if v_owner is null or v_admin is null or v_broker is null or v_broker2 is null then
    raise exception 'Demo accounts are missing from auth.users — run scripts/demo-reset.mjs, not this file alone.';
  end if;

  -- Wipe. The tables are emptied one by one first: their delete triggers
  -- write to activity_log, which needs the organization row to still exist.
  delete from public.comments where org_id = v_org;
  delete from public.tasks where org_id = v_org;
  delete from public.deals where org_id = v_org;
  delete from public.buyer_requirements where org_id = v_org;
  delete from public.listing_service_items where org_id = v_org;
  delete from public.listing_document_links where org_id = v_org;
  delete from public.listings where org_id = v_org;
  delete from public.clients where org_id = v_org;
  delete from public.partner_reviews where org_id = v_org;
  delete from public.partners where org_id = v_org;
  delete from public.groups where org_id = v_org;
  delete from public.contact_groups where org_id = v_org;
  delete from public.municipality_contacts where org_id = v_org;
  delete from public.request_templates where org_id = v_org;
  update public.profiles set org_id = null where org_id = v_org;
  delete from public.activity_log where org_id = v_org;
  -- Whatever is left (memberships, price history...) cascades from here.
  delete from public.organizations where id = v_org;
  delete from public.user_google_tokens where user_id in (v_owner, v_admin, v_broker, v_broker2);
  delete from public.ai_fill_requests where user_id in (v_owner, v_admin, v_broker, v_broker2);

  insert into public.organizations (id, name, created_by)
  values (v_org, 'Demo NT agentūra', v_owner);

  update public.profiles p set
    org_id = v_org,
    is_platform_admin = false,
    role = x.role::public.org_role,
    full_name = x.full_name,
    phone = x.phone,
    bio = x.bio,
    avatar_url = null,
    specializations = x.specs,
    languages = array['Lietuvių', 'Anglų'],
    testimonials = '[]'::jsonb,
    listing_signature = x.full_name || E'\nDemo NT agentūra\n' || x.phone
  from (values
    (v_owner, 'owner', 'Ona Petraitienė', '+370 600 00001',
      'Agentūros vadovė, 15 metų NT rinkoje.', array['Gyvenamasis NT', 'Komercinis NT']),
    (v_admin, 'admin', 'Tomas Kazlauskas', '+370 600 00002',
      'Administruoja sandorius ir dokumentus.', array['Sandorių administravimas']),
    (v_broker, 'agent', 'Lukas Jankauskas', '+370 600 00003',
      'Butai Vilniaus centre ir Antakalnyje.', array['Butai', 'Nuoma']),
    (v_broker2, 'agent', 'Eglė Stankevičiūtė', '+370 600 00004',
      'Namai ir sklypai Vilniaus rajone.', array['Namai', 'Sklypai'])
  ) as x(id, role, full_name, phone, bio, specs)
  where p.id = x.id;

  insert into public.org_memberships (user_id, org_id, role) values
    (v_owner, v_org, 'owner'),
    (v_admin, v_org, 'admin'),
    (v_broker, v_org, 'agent'),
    (v_broker2, v_org, 'agent');

  insert into public.groups (id, org_id, name, created_by)
  values (g1, v_org, 'Butų komanda', v_owner);
  insert into public.group_members (group_id, user_id) values (g1, v_broker), (g1, v_broker2);

  insert into public.contact_groups (org_id, name, created_by)
  values (v_org, 'Pirmo būsto pirkėjai', v_owner);

  -- Partners -----------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', v_owner::text, true);

  insert into public.partners (id, org_id, created_by, name, category, phone, email, company, notes) values
    (p1, v_org, v_owner, 'Rasa Vaitkienė', 'Notaras', '+370 600 00101', 'notaras@example.com', 'Demo notarų biuras', 'Greitai suderina laikus, ir šeštadieniais.'),
    (p2, v_org, v_owner, 'Mindaugas Paulauskas', 'NT fotografas', '+370 600 00102', 'foto@example.com', 'Demo Foto', 'Foto + 3D turas, rezultatas per 2 d.'),
    (p3, v_org, v_owner, 'Jurgita Butkienė', 'Būsto paskolų brokeris', '+370 600 00103', 'paskolos@example.com', 'Demo Finansai', null),
    (p4, v_org, v_owner, 'Darius Žukauskas', 'Kadastrinių matavimų specialistas', '+370 600 00104', 'matavimai@example.com', 'Demo Matavimai', null);

  insert into public.municipality_contacts (org_id, created_by, municipality, department, contact_name, email, phone, notes)
  values (v_org, v_owner, 'Vilniaus m. sav.', 'Urbanistikos skyrius', 'Specialistas', 'savivaldybe@example.com', '+370 600 00201', 'Dėl detaliųjų planų.');

  insert into public.request_templates (org_id, created_by, title, body, category) values
    (v_org, v_owner, 'Prašymas išduoti pažymą', E'Prašome išduoti pažymą apie [objektas]...\n\nPagarbiai,\nDemo NT agentūra', '06_savivaldybe'),
    (v_org, v_owner, 'Apžiūros patvirtinimas', E'Sveiki,\n\npatvirtiname apžiūrą [data] [laikas] adresu [adresas].', '01_klientai');

  -- Listings -----------------------------------------------------------------
  perform set_config('request.jwt.claim.sub', v_broker::text, true);

  insert into public.listings (
    id, org_id, created_by, title, description, address, property_type, status, price, area_sqm, rooms,
    floor, floors_total, year_built, building_type, finishing_status, heating_types, deal_type, subtype,
    energy_class, country, municipality, settlement, microdistrict, street, house_number, apartment_number,
    apartment_number_visible, has_elevator, is_renovated, lat, lon, public_token, editor_ids, created_at
  ) values
    (l1, v_org, v_broker, 'Šviesus 2 kambarių butas Antakalnyje',
      'Renovuotame name, pro langus matyti pušynas. Butas įrengtas, su baldais ir buitine technika. Šalia mokyklos, darželiai ir parduotuvės.',
      'Antakalnio g. 1, Vilnius', 'apartment', 'active', 129000, 48.5, 2, 4, 5, 1975, 'Blokinis', 'Įrengtas',
      array['Centrinis'], 'Pardavimas', 'Butas', 'C', 'Lietuva', 'Vilniaus m. sav.', 'Vilnius', 'Antakalnis',
      'Antakalnio g.', '1', '12', false, false, true, 54.7006, 25.3076,
      'a0000000-0000-4000-8000-00000000d001', array[]::uuid[], now() - interval '20 days'),
    (l2, v_org, v_broker, '3 kambarių butas senamiestyje',
      'Aukštos lubos, medinės grindys, vidinis kiemas. Puikiai tinka gyventi arba nuomoti.',
      'Pilies g. 2, Vilnius', 'apartment', 'reserved', 245000, 74, 3, 2, 3, 1910, 'Mūrinis', 'Įrengtas',
      array['Centrinis'], 'Pardavimas', 'Butas', 'D', 'Lietuva', 'Vilniaus m. sav.', 'Vilnius', 'Senamiestis',
      'Pilies g.', '2', '5', false, false, true, 54.6833, 25.2893, null, array[]::uuid[], now() - interval '35 days'),
    (l3, v_org, v_broker, 'Studija Naujamiestyje nuomai',
      'Nauja statyba, A++ klasė, požeminė parkavimo vieta. Ilgalaikei nuomai.',
      'Kauno g. 3, Vilnius', 'apartment', 'active', 650, 29, 1, 6, 9, 2022, 'Monolitinis', 'Įrengtas',
      array['Aeroterminis'], 'Nuoma', 'Butas', 'A++', 'Lietuva', 'Vilniaus m. sav.', 'Vilnius', 'Naujamiestis',
      'Kauno g.', '3', '41', false, true, false, 54.6722, 25.2735, null, array[]::uuid[], now() - interval '6 days'),
    (l4, v_org, v_broker2, 'Kotedžas Pavilnyje su sklypu',
      '140 m² namas, 8 arų sklypas, terasa ir sodas. Iki centro 10 min. automobiliu.',
      'Pavilnio g. 4, Vilnius', 'house', 'active', 289000, 140, 5, null, 2, 2016, 'Karkasinis', 'Įrengtas',
      array['Geoterminis'], 'Pardavimas', 'Namas (gyvenamasis)', 'A+', 'Lietuva', 'Vilniaus m. sav.', 'Vilnius', 'Pavilnys',
      'Pavilnio g.', '4', null, true, false, false, 54.6907, 25.3563, null, array[]::uuid[], now() - interval '12 days'),
    (l5, v_org, v_broker2, 'Sklypas namų statybai Avižieniuose',
      '12 arų sklypas, elektra ir vandentiekis prie sklypo ribos, asfaltuotas privažiavimas.',
      'Avižienių k., Vilniaus r.', 'land', 'active', 59000, null, null, null, null, null, null, null,
      null, 'Pardavimas', null, null, 'Lietuva', 'Vilniaus r. sav.', 'Avižieniai', null,
      null, null, null, true, false, false, 54.7637, 25.2493, null, array[]::uuid[], now() - interval '3 days'),
    (l6, v_org, v_owner, 'Biuro patalpos Šnipiškėse',
      '210 m² atviro tipo biuras verslo centre, 6 parkavimo vietos, konferencijų salė.',
      'Konstitucijos pr. 5, Vilnius', 'commercial', 'active', 3900, 210, 6, 8, 18, 2014, 'Monolitinis', 'Įrengtas',
      array['Centrinis'], 'Nuoma', null, 'A', 'Lietuva', 'Vilniaus m. sav.', 'Vilnius', 'Šnipiškės',
      'Konstitucijos pr.', '5', null, true, true, false, 54.6964, 25.2744, null, array[v_broker]::uuid[], now() - interval '50 days'),
    (l7, v_org, v_broker, '1 kambario butas Žirmūnuose',
      'Kompaktiškas butas su balkonu, tvarkinga laiptinė, šalia Neris.',
      'Žirmūnų g. 6, Vilnius', 'apartment', 'sold', 89000, 31, 1, 3, 5, 1968, 'Blokinis', 'Dalinė apdaila',
      array['Centrinis'], 'Pardavimas', 'Butas', 'E', 'Lietuva', 'Vilniaus m. sav.', 'Vilnius', 'Žirmūnai',
      'Žirmūnų g.', '6', '18', false, false, false, 54.7032, 25.2981, null, array[]::uuid[], now() - interval '80 days'),
    (l8, v_org, v_broker2, 'Sodo namas prie ežero',
      'Sezoninis namelis, 6 arai, 150 m iki ežero. Tinka poilsiui.',
      'Trakų r. sav., Rykantai', 'house', 'paused', 45000, 42, 2, null, 1, 1990, 'Medinis', 'Dalinė apdaila',
      array['Kietu kuru'], 'Pardavimas', 'Sodo namas', null, 'Lietuva', 'Trakų r. sav.', 'Rykantai', null,
      null, null, null, true, false, false, 54.6215, 24.9622, null, array[]::uuid[], now() - interval '60 days');

  -- A price drop, so the price history isn't a single dot.
  update public.listings set price = 124900 where id = l1;
  update public.listings set sold_at = now() - interval '9 days', sold_commission = 2670 where id = l7;

  -- Clients ------------------------------------------------------------------
  insert into public.clients (
    id, org_id, created_by, client_types, first_name, last_name, phone, email, company_name, position,
    comment, groups, shared_with, birthday, listing_ids, created_at
  ) values
    (c1, v_org, v_broker, array['Privatus asmuo'], 'Jonas', 'Petrauskas', '+370 600 10001', 'jonas.p@example.com', null, null,
      'Ieško 2–3 kambarių buto Antakalnyje, turi paskolos patvirtinimą.', array['Pirmo būsto pirkėjai'], array[]::uuid[], v_day + 3, array[l1]::uuid[], now() - interval '18 days'),
    (c2, v_org, v_broker, array['Privatus asmuo'], 'Agnė', 'Vasiliauskaitė', '+370 600 10002', 'agne.v@example.com', null, null,
      'Parduoda butą senamiestyje, nori parduoti iki vasaros.', array[]::text[], array[v_broker2]::uuid[], null, array[l2]::uuid[], now() - interval '36 days'),
    (c3, v_org, v_broker, array['Privatus asmuo'], 'Paulius', 'Mockus', '+370 600 10003', 'paulius.m@example.com', null, null,
      'Nuomininkas, ieško studijos ilgam laikui, turi šunį.', array[]::text[], array[]::uuid[], null, array[l3]::uuid[], now() - interval '5 days'),
    (c4, v_org, v_broker2, array['Privatus asmuo'], 'Rūta', 'Lukošienė', '+370 600 10004', 'ruta.l@example.com', null, null,
      'Šeima su dviem vaikais, ieško namo Vilniaus pakraštyje.', array[]::text[], array[]::uuid[], null, array[l4]::uuid[], now() - interval '11 days'),
    (c5, v_org, v_broker2, array['Privatus asmuo'], 'Andrius', 'Kavaliauskas', '+370 600 10005', 'andrius.k@example.com', null, null,
      'Parduoda sklypą Avižieniuose.', array[]::text[], array[]::uuid[], null, array[l5]::uuid[], now() - interval '4 days'),
    (c6, v_org, v_owner, array['Įmonė'], 'Laura', 'Grigaitė', '+370 600 10006', 'laura@demo-imone.example.com', 'UAB „Demo Technologijos“', 'Administracijos vadovė',
      'Ieško ~200 m² biuro, sprendimas iki mėnesio pabaigos.', array['Verslo / komercinio NT pirkėjai'], array[]::uuid[], null, array[l6]::uuid[], now() - interval '45 days'),
    (c7, v_org, v_broker, array['Privatus asmuo'], 'Mantas', 'Urbonas', '+370 600 10007', 'mantas.u@example.com', null, null,
      'Pirko butą Žirmūnuose. Rekomenduoja draugams.', array[]::text[], array[]::uuid[], null, array[l7]::uuid[], now() - interval '75 days'),
    (c8, v_org, v_broker, array['Privatus asmuo'], 'Ieva', 'Balčiūnaitė', '+370 600 10008', 'ieva.b@example.com', null, null,
      'Investuotoja, domina butai nuomai iki 150 000 €.', array['Investuotojai'], array[]::uuid[], v_day + 12, array[]::uuid[], now() - interval '9 days'),
    (c9, v_org, v_broker2, array['Privatus asmuo'], 'Vytautas', 'Rimkus', '+370 600 10009', 'vytautas.r@example.com', null, null,
      'Sodo namo savininkas, pardavimas sustabdytas iki pavasario.', array[]::text[], array[]::uuid[], null, array[l8]::uuid[], now() - interval '58 days'),
    (c10, v_org, v_owner, array['Įmonė'], 'Simona', 'Navickienė', '+370 600 10010', 'simona@demo-statyba.example.com', 'UAB „Demo Statyba“', 'Pardavimų vadovė',
      'NT vystytojas, 2027 m. pradės naują projektą Pašilaičiuose.', array['NT vystytojai'], array[v_admin]::uuid[], null, array[]::uuid[], now() - interval '30 days');

  update public.listings set sold_to_client_id = c7 where id = l7;

  -- Buyer requirements -------------------------------------------------------
  insert into public.buyer_requirements (
    id, org_id, created_by, client_id, is_shared, title, deal_type, property_main, property_subtypes,
    country, city, district, area_min, area_max, price_min, price_max, rooms, urgency, status, comment
  ) values
    (r1, v_org, v_broker, c1, true, 'Jonas P.: 2–3 k. butas Antakalnyje', 'pirkimas', 'gyvenamasis', array['Butas'],
      'Lietuva', 'Vilnius', 'Antakalnis', 45, 70, 100000, 140000, '2-3', 'high', 'active', 'Svarbu: renovuotas namas.'),
    (r2, v_org, v_broker2, c4, false, 'Rūta L.: namas Vilniaus pakraštyje', 'pirkimas', 'gyvenamasis', array['Namas', 'Kotedžas'],
      'Lietuva', 'Vilnius', null, 110, 180, 200000, 300000, '4+', 'normal', 'active', null),
    (r3, v_org, v_owner, c6, true, 'UAB „Demo Technologijos“: biuras', 'nuoma', 'komercinis', array['Biuras'],
      'Lietuva', 'Vilnius', 'Šnipiškės', 180, 250, 3000, 4500, null, 'urgent', 'active', 'Reikia bent 5 parkavimo vietų.');

  -- Deals --------------------------------------------------------------------
  insert into public.deals (org_id, listing_id, client_id, created_by, final_price, commission_amount, expenses_amount, deal_date, deal_type, notes) values
    (v_org, l7, c7, v_broker, 89000, 2670, 150, v_day - 9, 'sale', 'Sandoris pas notarą R. Vaitkienę.'),
    (v_org, l2, c2, v_broker, 245000, 7350, 400, v_day + 14, 'sale', 'Rezervuota, laukiama banko sprendimo.'),
    (v_org, l6, c6, v_owner, 3900, 3900, 0, v_day + 7, 'rent', 'Vieno mėnesio nuomos mokestis kaip komisinis.');

  -- Tasks: spread around today so the calendar and dashboard are never empty.
  insert into public.tasks (
    id, org_id, created_by, assigned_to, title, description, start_time, end_time, status, priority,
    client_id, listing_id, partner_id, task_type, location, term, reminder_minutes
  ) values
    (t1, v_org, v_broker, array[v_broker], 'Apžiūra: Jonas P. · Antakalnio butas', 'Pasiimti raktus iš savininko.',
      ((v_day + time '10:00') at time zone 'Europe/Vilnius'), ((v_day + time '10:45') at time zone 'Europe/Vilnius'), 'todo', 'high', c1, l1, null, 'viewing', 'Antakalnio g. 1, Vilnius', 'short', 60),
    (gen_random_uuid(), v_org, v_broker, array[v_broker], 'Skambutis: Paulius M. dėl studijos', null,
      ((v_day + time '14:30') at time zone 'Europe/Vilnius'), ((v_day + time '14:45') at time zone 'Europe/Vilnius'), 'todo', 'medium', c3, l3, null, 'call', null, 'short', 15),
    (gen_random_uuid(), v_org, v_admin, array[v_admin, v_broker], 'Notaras: Agnė V. buto sandoris', 'Paruošti sutarties projektą.',
      ((v_day + 2 + time '11:00') at time zone 'Europe/Vilnius'), ((v_day + 2 + time '12:00') at time zone 'Europe/Vilnius'), 'todo', 'high', c2, l2, p1, 'notary', 'Demo notarų biuras', 'short', 120),
    (gen_random_uuid(), v_org, v_broker2, array[v_broker2], 'Apžiūra: Rūta L. · Pavilnio kotedžas', null,
      ((v_day + 1 + time '17:00') at time zone 'Europe/Vilnius'), ((v_day + 1 + time '18:00') at time zone 'Europe/Vilnius'), 'todo', 'medium', c4, l4, null, 'viewing', 'Pavilnio g. 4, Vilnius', 'short', 60),
    (gen_random_uuid(), v_org, v_owner, array[v_owner], 'Susitikimas: UAB „Demo Technologijos“', 'Aptarti nuomos sąlygas ir parkavimą.',
      ((v_day + 3 + time '09:30') at time zone 'Europe/Vilnius'), ((v_day + 3 + time '10:30') at time zone 'Europe/Vilnius'), 'todo', 'high', c6, l6, null, 'meeting', 'Konstitucijos pr. 5, Vilnius', 'short', 30),
    (gen_random_uuid(), v_org, v_broker2, array[v_broker2], 'Atvirų durų diena: Pavilnio kotedžas', null,
      ((v_day + 5 + time '12:00') at time zone 'Europe/Vilnius'), ((v_day + 5 + time '15:00') at time zone 'Europe/Vilnius'), 'todo', 'medium', null, l4, null, 'open_house', 'Pavilnio g. 4, Vilnius', 'short', 1440),
    (gen_random_uuid(), v_org, v_broker, array[v_broker], 'Užsakyti fotosesiją studijai', null,
      ((v_day - 2 + time '09:00') at time zone 'Europe/Vilnius'), null, 'done', 'low', null, l3, p2, null, null, 'short', null),
    (gen_random_uuid(), v_org, v_broker2, array[v_broker2], 'Kadastriniai matavimai: Avižienių sklypas', null,
      ((v_day + 8 + time '13:00') at time zone 'Europe/Vilnius'), null, 'todo', 'medium', c5, l5, p4, null, 'Avižienių k.', 'long', null),
    (gen_random_uuid(), v_org, v_owner, array[v_owner], 'Skambutis: UAB „Demo Statyba“ dėl naujo projekto', 'Aptarti, kada pradės pardavimus Pašilaičiuose.',
      ((v_day + time '16:00') at time zone 'Europe/Vilnius'), ((v_day + time '16:30') at time zone 'Europe/Vilnius'), 'todo', 'medium', c10, null, null, 'call', null, 'short', 15),
    (gen_random_uuid(), v_org, v_owner, array[]::uuid[], 'Atnaujinti kainas pasyviems objektams', 'Peržiūrėti visus pasyvius objektus prieš pavasarį.',
      ((v_day + 10 + time '09:00') at time zone 'Europe/Vilnius'), null, 'todo', 'low', null, null, null, null, null, 'long', null);

  update public.tasks set assigned_group_id = g1 where title = 'Atnaujinti kainas pasyviems objektams' and org_id = v_org;

  -- Service checklist for one listing.
  insert into public.listing_service_items (org_id, listing_id, category, item, done, partner_id) values
    (v_org, l1, 'Dokumentai', 'Nuosavybės dokumentų patikra', true, null),
    (v_org, l1, 'Matavimai', 'Kadastriniai matavimai', true, p4),
    (v_org, l1, 'NT patikra ir pristatymas', 'NT fotografija', false, p2);

  -- Comments ------------------------------------------------------------------
  insert into public.comments (org_id, entity_type, entity_id, created_by, body, created_at) values
    (v_org, 'listing', l1::text, v_broker, 'Savininkas sutinka nuleisti kainą iki 124 900 €.', now() - interval '2 days'),
    (v_org, 'client', c1::text, v_broker, 'Paskolos patvirtinimas galioja iki mėnesio pabaigos.', now() - interval '1 day'),
    (v_org, 'task', t1::text, v_owner, 'Primink, kad kaimynai daro remontą: geriau apžiūra po 10 val.', now() - interval '3 hours');

  -- Setting up the profiles above ran without a signed-in user, which the
  -- activity feed would show as "former member" entries: drop those.
  delete from public.activity_log where org_id = v_org and actor_id is null;

  perform set_config('request.jwt.claim.sub', '', true);
end
$$;
