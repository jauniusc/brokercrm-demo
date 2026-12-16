-- Phone numbers are now saved in one form ("+37061234567"), so search and
-- the duplicate-client check can match them. This brings the numbers that
-- were saved before into the same form. Mirrors normalizePhone() in
-- src/lib/phone.ts.

create or replace function public.normalize_phone(p_raw text)
returns text
language plpgsql
immutable
set search_path = public
as $$
declare
  t text := btrim(p_raw);
  d text;
begin
  if t is null or t = '' then
    return null;
  end if;

  d := regexp_replace(t, '\D', '', 'g');
  if d = '' then
    return t;
  end if;

  if left(t, 1) = '+' then
    return '+' || d;
  end if;
  if left(d, 2) = '00' then
    return '+' || substr(d, 3);
  end if;
  if left(d, 3) = '370' and length(d) = 11 then
    return '+' || d;
  end if;
  if left(d, 1) = '8' and length(d) = 9 then
    return '+370' || substr(d, 2);
  end if;
  if length(d) = 8 and left(d, 1) ~ '[3-9]' then
    return '+370' || d;
  end if;

  return t;
end;
$$;

-- Clients and leads show "last activity" from updated_at; reformatting a
-- number isn't activity, so their updated_at triggers stay off meanwhile.
alter table public.clients disable trigger clients_set_updated_at;
update public.clients
set phone = public.normalize_phone(phone)
where phone is distinct from public.normalize_phone(phone);
alter table public.clients enable trigger clients_set_updated_at;

alter table public.leads disable trigger leads_set_updated_at;
update public.leads
set phone = public.normalize_phone(phone)
where phone is distinct from public.normalize_phone(phone);
alter table public.leads enable trigger leads_set_updated_at;

update public.partners
set phone = public.normalize_phone(phone)
where phone is distinct from public.normalize_phone(phone);

update public.municipality_contacts
set phone = public.normalize_phone(phone)
where phone is distinct from public.normalize_phone(phone);

update public.profiles
set phone = public.normalize_phone(phone)
where phone is distinct from public.normalize_phone(phone);
