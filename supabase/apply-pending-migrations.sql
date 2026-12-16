-- Visos laukiančios migracijos viename faile.
--
-- Jei Supabase SQL editorius mes „syntax error at end of input“ — vadinasi
-- įklijuotas tekstas nukirstas. Tada paleisk failus po vieną iš
-- supabase/migrations/ (ta pačia tvarka kaip žemiau) — kiekvienas jų yra
-- savarankiškas ir saugus paleisti pakartotinai.
--
-- DĖMESIO, negrįžtama:
--   * iš public.tasks numetami stulpeliai tags, parent_task_id,
--     recurrence_id, recurrence_freq (subužduotys tampa paprastomis
--     užduotimis, kartojimo eilutės lieka atskiromis užduotimis);
--   * užduočių statusas 'in_progress' paverčiamas 'todo';
--   * iš public.buyer_requirements numetamas stulpelis energy_class.
--
-- Prieš paleidžiant verta pasidaryti duomenų bazės kopiją.

-- ===========================================================================
-- 20261011000000_activity_log.sql
-- ===========================================================================

-- A real activity log ("veiksmų žurnalas"): who created, changed or deleted
-- what, across the whole CRM. Until now the dashboard feed was reconstructed
-- from created_by/created_at on the records themselves, so it could only ever
-- show creations — an edit or a delete left no trace at all.
--
-- The log is written by database triggers rather than by each server action,
-- so nothing can be written past it: an update through an RPC, the admin
-- client or the SQL editor is recorded the same way as one through a form.
create table if not exists public.activity_log (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  -- Null when the account has since been deleted, or when a row was written
  -- by a background job rather than a person.
  actor_id uuid references auth.users (id) on delete set null,
  action text not null check (action in ('create', 'update', 'delete')),
  entity_type text not null,
  -- Text, not uuid: the record it points at may already be gone, and a few
  -- entities (documents) are identified by a storage path.
  entity_id text,
  entity_label text,
  -- Which columns an update touched, so the log can say "pakeitė terminą"
  -- rather than just "pakeitė užduotį".
  changed_fields text[],
  created_at timestamptz not null default now()
);

create index if not exists activity_log_org_created_idx on public.activity_log (org_id, created_at desc);
create index if not exists activity_log_entity_idx on public.activity_log (entity_type, entity_id);
create index if not exists activity_log_actor_idx on public.activity_log (org_id, actor_id);

alter table public.activity_log enable row level security;

-- Read-only to everyone: the log is append-only and written exclusively by
-- the security-definer trigger below, so there are deliberately no insert,
-- update or delete policies — not even for platform admins.
drop policy if exists "Platform admins view all activity" on public.activity_log;
create policy "Platform admins view all activity"
on public.activity_log for select
using (public.is_platform_admin());

drop policy if exists "Members view activity in their organization" on public.activity_log;
create policy "Members view activity in their organization"
on public.activity_log for select
using (org_id = public.current_org_id());

-- One generic trigger function for every logged table. Arguments:
--   TG_ARGV[0]   the entity type recorded in the log ('task', 'client', …)
--   TG_ARGV[1..] columns joined with a space to form the human-readable label
create or replace function public.log_activity()
returns trigger
language plpgsql
security definer
set search_path = public
as $log_activity$
declare
  v_old jsonb;
  v_new jsonb;
  v_row jsonb;
  v_action text;
  v_org uuid;
  v_parts text[] := '{}';
  v_changed text[] := '{}';
  v_key text;
  v_value text;
  i integer;
begin
  if TG_OP = 'INSERT' then
    v_action := 'create';
    v_new := to_jsonb(NEW);
    v_row := v_new;
  elsif TG_OP = 'UPDATE' then
    v_action := 'update';
    v_old := to_jsonb(OLD);
    v_new := to_jsonb(NEW);
    v_row := v_new;
  else
    v_action := 'delete';
    v_old := to_jsonb(OLD);
    v_row := v_old;
  end if;

  v_org := nullif(v_row->>'org_id', '')::uuid;

  -- A row with no organization (e.g. a profile created at sign-up, before
  -- anyone assigned it) belongs to no log.
  if v_org is null then
    return case when TG_OP = 'DELETE' then OLD else NEW end;
  end if;

  if TG_OP = 'UPDATE' then
    for v_key in select key from jsonb_each(v_new)
    loop
      if v_key <> 'updated_at' and v_new -> v_key is distinct from v_old -> v_key then
        v_changed := v_changed || v_key;
      end if;
    end loop;

    -- Touching a row without changing anything a person would recognize as a
    -- change (a bare `updated_at` bump) isn't worth a log entry.
    if array_length(v_changed, 1) is null then
      return NEW;
    end if;
  end if;

  for i in 1 .. TG_NARGS - 1 loop
    v_value := nullif(trim(coalesce(v_row->>TG_ARGV[i], '')), '');
    if v_value is not null then
      v_parts := v_parts || v_value;
    end if;
  end loop;

  insert into public.activity_log (
    org_id, actor_id, action, entity_type, entity_id, entity_label, changed_fields
  )
  values (
    v_org,
    -- auth.uid() is null for service-role writes; the record's own author is
    -- the best answer left in that case.
    coalesce(auth.uid(), nullif(v_row->>'created_by', '')::uuid),
    v_action,
    TG_ARGV[0],
    v_row->>'id',
    left(nullif(array_to_string(v_parts, ' '), ''), 200),
    case when array_length(v_changed, 1) is null then null else v_changed end
  );

  return case when TG_OP = 'DELETE' then OLD else NEW end;
end;
$log_activity$;

drop trigger if exists listings_activity_log on public.listings;
create trigger listings_activity_log
after insert or update or delete on public.listings
for each row execute function public.log_activity('listing', 'title');

drop trigger if exists clients_activity_log on public.clients;
create trigger clients_activity_log
after insert or update or delete on public.clients
for each row execute function public.log_activity('client', 'first_name', 'last_name', 'company_name');

drop trigger if exists tasks_activity_log on public.tasks;
create trigger tasks_activity_log
after insert or update or delete on public.tasks
for each row execute function public.log_activity('task', 'title');

drop trigger if exists deals_activity_log on public.deals;
create trigger deals_activity_log
after insert or update or delete on public.deals
for each row execute function public.log_activity('deal', 'deal_date');

drop trigger if exists buyer_requirements_activity_log on public.buyer_requirements;
create trigger buyer_requirements_activity_log
after insert or update or delete on public.buyer_requirements
for each row execute function public.log_activity('requirement', 'title');

drop trigger if exists comments_activity_log on public.comments;
create trigger comments_activity_log
after insert or update or delete on public.comments
for each row execute function public.log_activity('comment', 'body');

drop trigger if exists partners_activity_log on public.partners;
create trigger partners_activity_log
after insert or update or delete on public.partners
for each row execute function public.log_activity('partner', 'name', 'category');

drop trigger if exists partner_reviews_activity_log on public.partner_reviews;
create trigger partner_reviews_activity_log
after insert or update or delete on public.partner_reviews
for each row execute function public.log_activity('partner_review', 'comment');

drop trigger if exists groups_activity_log on public.groups;
create trigger groups_activity_log
after insert or update or delete on public.groups
for each row execute function public.log_activity('group', 'name');

drop trigger if exists municipality_contacts_activity_log on public.municipality_contacts;
create trigger municipality_contacts_activity_log
after insert or update or delete on public.municipality_contacts
for each row execute function public.log_activity('municipality_contact', 'municipality', 'contact_name');

drop trigger if exists request_templates_activity_log on public.request_templates;
create trigger request_templates_activity_log
after insert or update or delete on public.request_templates
for each row execute function public.log_activity('request_template', 'title');

drop trigger if exists profiles_activity_log on public.profiles;
create trigger profiles_activity_log
after insert or update or delete on public.profiles
for each row execute function public.log_activity('profile', 'email');

-- ===========================================================================
-- 20261012000000_task_simplification.sql
-- ===========================================================================

-- Tasks lose the parts the agency never used and gain the two it asked for.
--
-- Gone: subtasks, repeats, free-form tags, and the "Vykdoma" middle state —
-- a task is either done or it isn't. Existing subtasks become ordinary
-- tasks and materialized repeat occurrences stay as the separate tasks they
-- always were, so nothing disappears from anybody's list.
--
-- New: where the task happens, and how long before it starts to remind.

alter table public.tasks
  add column if not exists location text,
  add column if not exists reminder_minutes integer
    check (reminder_minutes is null or (reminder_minutes >= 0 and reminder_minutes <= 20160));

-- Two states only. Anything still marked as in progress is simply not done.
update public.tasks set status = 'todo' where status = 'in_progress';

alter table public.tasks drop constraint if exists tasks_status_check;
alter table public.tasks
  add constraint tasks_status_check check (status in ('todo', 'done'));

drop index if exists public.tasks_parent_task_id_idx;
drop index if exists public.tasks_recurrence_id_idx;

alter table public.tasks
  drop column if exists tags,
  drop column if exists parent_task_id,
  drop column if exists recurrence_id,
  drop column if exists recurrence_freq;

-- ===========================================================================
-- 20261012010000_contact_photos.sql
-- ===========================================================================

-- A photo for a client or a specialist, so a broker recognises who a task
-- is about at a glance. Without one the interface falls back to initials,
-- so a photo is always optional.
--
-- The bucket is private (unlike avatars): these are the agency's customers,
-- and their pictures are read through short-lived signed URLs only by
-- members of the organization that owns the record.
alter table public.clients add column if not exists photo_path text;
alter table public.partners add column if not exists photo_path text;

insert into storage.buckets (id, name, public)
values ('contact-photos', 'contact-photos', false)
on conflict (id) do nothing;

update storage.buckets set
  file_size_limit = 5242880, -- 5 MB
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
where id = 'contact-photos';

drop policy if exists "Platform admins manage all contact photos" on storage.objects;
create policy "Platform admins manage all contact photos"
on storage.objects for all
using (bucket_id = 'contact-photos' and public.is_platform_admin())
with check (bucket_id = 'contact-photos' and public.is_platform_admin());

-- Path convention: <org_id>/<contact_id>-<timestamp>.<ext>, scoped by org
-- the same way listing images and task attachments already are.
drop policy if exists "Members manage contact photos in their organization" on storage.objects;
create policy "Members manage contact photos in their organization"
on storage.objects for all
using (
  bucket_id = 'contact-photos'
  and (storage.foldername(name))[1] = public.current_org_id()::text
)
with check (
  bucket_id = 'contact-photos'
  and (storage.foldername(name))[1] = public.current_org_id()::text
);

-- ===========================================================================
-- 20261013000000_contacts_objects_and_groups.sql
-- ===========================================================================

-- Contacts ("Kontaktai", formerly Klientai) get two things they were
-- missing: the objects they are about, and groups the agency defines itself
-- instead of only the built-in ones.
--
-- Written so it can be applied in any order and re-applied safely: every
-- object is created only when it isn't there yet, and the activity-log
-- trigger is attached only if the log's function already exists (it comes
-- from 20261011000000_activity_log.sql). Re-run this file after that one to
-- pick the trigger up.

-- Which NT objects a contact is tied to. An array rather than a join table,
-- the same shape assigned_to/shared_with already use on tasks and clients.
alter table public.clients add column if not exists listing_ids uuid[];

-- Agency-defined contact groups. A group exists here even while it is
-- empty; membership itself stays in clients.groups (text[]), so the
-- built-in groups and the agency's own behave identically everywhere.
create table if not exists public.contact_groups (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  name text not null,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  unique (org_id, name)
);

alter table public.contact_groups enable row level security;

drop policy if exists "Platform admins manage all contact groups" on public.contact_groups;
create policy "Platform admins manage all contact groups"
on public.contact_groups for all
using (public.is_platform_admin())
with check (public.is_platform_admin());

drop policy if exists "Members view contact groups in their organization" on public.contact_groups;
create policy "Members view contact groups in their organization"
on public.contact_groups for select
using (org_id = public.current_org_id());

drop policy if exists "Members create contact groups in their organization" on public.contact_groups;
create policy "Members create contact groups in their organization"
on public.contact_groups for insert
with check (org_id = public.current_org_id() and created_by = auth.uid());

drop policy if exists "Members rename contact groups in their organization" on public.contact_groups;
create policy "Members rename contact groups in their organization"
on public.contact_groups for update
using (org_id = public.current_org_id())
with check (org_id = public.current_org_id());

drop policy if exists "Creators and owners delete contact groups" on public.contact_groups;
create policy "Creators and owners delete contact groups"
on public.contact_groups for delete
using (
  org_id = public.current_org_id()
  and (
    created_by = auth.uid()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.org_id = public.current_org_id() and p.role = 'owner'
    )
  )
);

-- Only once the activity log itself exists.
do $contact_groups_log$
begin
  if exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'log_activity'
  ) then
    drop trigger if exists contact_groups_activity_log on public.contact_groups;
    create trigger contact_groups_activity_log
    after insert or update or delete on public.contact_groups
    for each row execute function public.log_activity('contact_group', 'name');
  end if;
end
$contact_groups_log$;

-- ===========================================================================
-- 20261014000000_requirements_rework.sql
-- ===========================================================================

-- Klientų poreikiai, reworked: a real property category instead of one free
-- "Pirkėjo poreikis" line, a proper place (country / city / district /
-- street), how urgent it is and by when, a comment — and a way to close one
-- off when the object is actually found, with the commission it brought.
--
-- Safe to apply in any order and to re-apply.

alter table public.buyer_requirements
  -- One of the seven main categories, plus whatever sub-choices it offers.
  add column if not exists property_main text,
  add column if not exists property_subtypes text[],
  add column if not exists country text,
  add column if not exists city text,
  add column if not exists district text,
  add column if not exists street text,
  add column if not exists comment text,
  -- How soon they need it, and the window they are looking within.
  add column if not exists urgency text,
  add column if not exists period_from date,
  add column if not exists period_to date,
  -- Filled in when the requirement is closed as "found".
  add column if not exists matched_listing_id uuid references public.listings (id) on delete set null,
  add column if not exists commission_amount numeric,
  add column if not exists closed_at timestamptz;

-- Energy class was never used on a requirement — it belongs to the object.
alter table public.buyer_requirements drop column if exists energy_class;

alter table public.buyer_requirements drop constraint if exists buyer_requirements_urgency_check;
alter table public.buyer_requirements
  add constraint buyer_requirements_urgency_check
  check (urgency is null or urgency in ('low', 'normal', 'high', 'urgent'));

-- "found" joins active/archived: the object was found and the deal closed.
alter table public.buyer_requirements drop constraint if exists buyer_requirements_status_check;
alter table public.buyer_requirements
  add constraint buyer_requirements_status_check
  check (status in ('active', 'archived', 'found'));

-- Money and size can never be negative. NOT VALID so an odd legacy row
-- doesn't block the migration; every new write is checked.
do $requirement_ranges$
declare
  col text;
begin
  foreach col in array array['area_min', 'area_max', 'price_min', 'price_max', 'commission_amount']
  loop
    execute format(
      'alter table public.buyer_requirements drop constraint if exists buyer_requirements_%s_nonneg',
      col
    );
    execute format(
      'alter table public.buyer_requirements add constraint buyer_requirements_%s_nonneg check (%I is null or %I >= 0) not valid',
      col, col, col
    );
  end loop;
end
$requirement_ranges$;

-- An object records who bought it and which requirement that answered, so
-- marking a sale can close both sides at once.
alter table public.listings
  add column if not exists sold_to_client_id uuid references public.clients (id) on delete set null,
  add column if not exists sold_requirement_id uuid references public.buyer_requirements (id) on delete set null,
  add column if not exists sold_commission numeric,
  add column if not exists sold_at timestamptz;

alter table public.listings drop constraint if exists listings_sold_commission_nonneg;
alter table public.listings
  add constraint listings_sold_commission_nonneg
  check (sold_commission is null or sold_commission >= 0) not valid;

create index if not exists buyer_requirements_status_idx
  on public.buyer_requirements (org_id, status);

-- ===========================================================================
-- 20261015000000_task_type_open_house.sql
-- ===========================================================================

-- "Atvirų durų diena" joins the quick task types, so the check has to let
-- it through. Safe to re-apply.
alter table public.tasks drop constraint if exists tasks_task_type_check;
alter table public.tasks
  add constraint tasks_task_type_check
  check (
    task_type is null
    or task_type in ('meeting', 'call', 'viewing', 'notary', 'open_house')
  );

-- ===========================================================================
-- 20261016000000_listing_document_links.sql
-- ===========================================================================

-- A document slot can hold a Google Drive link instead of (or as well as) an
-- uploaded file, so the agency doesn't have to keep every paper itself.
--
-- The CRM can't see or change who Google lets open a file — that is set in
-- Drive. What it can do is keep the link itself from leaking: only people
-- who may edit the object (its broker, the editors they granted, the
-- agency owner) can read, add or remove its links, exactly like its files.
--
-- Safe to apply in any order and to re-apply.

create table if not exists public.listing_document_links (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  listing_id uuid not null references public.listings (id) on delete cascade,
  category text not null,
  url text not null,
  label text,
  created_by uuid references auth.users (id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  -- Only Google Drive / Docs addresses: a link field that took any URL
  -- would be an easy way to plant something else behind a document name.
  constraint listing_document_links_url_check
    check (url ~ '^https://(drive|docs)\.google\.com/' and char_length(url) <= 2000),
  constraint listing_document_links_label_check
    check (label is null or char_length(label) <= 200),
  constraint listing_document_links_category_check
    check (category ~ '^[a-z_]{1,60}$')
);

create index if not exists listing_document_links_listing_idx
  on public.listing_document_links (listing_id);

alter table public.listing_document_links enable row level security;

drop policy if exists "Listing editors read document links" on public.listing_document_links;
create policy "Listing editors read document links"
on public.listing_document_links for select
using (org_id = public.current_org_id() and public.can_edit_listing(listing_id));

drop policy if exists "Listing editors add document links" on public.listing_document_links;
create policy "Listing editors add document links"
on public.listing_document_links for insert
with check (
  org_id = public.current_org_id()
  and public.can_edit_listing(listing_id)
  and created_by = auth.uid()
);

drop policy if exists "Listing editors remove document links" on public.listing_document_links;
create policy "Listing editors remove document links"
on public.listing_document_links for delete
using (org_id = public.current_org_id() and public.can_edit_listing(listing_id));

-- No update policy: a wrong link is removed and added again, which leaves
-- both steps in the activity log.

do $listing_document_links_log$
begin
  if exists (
    select 1
    from pg_proc p
    join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'public' and p.proname = 'log_activity'
  ) then
    drop trigger if exists listing_document_links_activity_log on public.listing_document_links;
    create trigger listing_document_links_activity_log
    after insert or delete on public.listing_document_links
    for each row execute function public.log_activity('listing_document_link', 'category', 'label');
  end if;
end
$listing_document_links_log$;

-- ===========================================================================
-- 20261017000000_activity_log_privacy.sql
-- ===========================================================================

-- The activity log showed every entry of the agency to every member — so a
-- broker could read a colleague's private client's name, the first 200
-- characters of a comment left on that client, and the title of a task they
-- were never allowed to open, even though the rows themselves stay hidden
-- from them by their own policies.
--
-- An entry is now visible when its viewer could see the record it is about:
--   * your own actions, always;
--   * the agency owner sees everything (they see every client, task and
--     deal anyway);
--   * otherwise the record must still exist and be visible to you under its
--     own table's policies — the check runs as the viewer (security
--     invoker), so it is exactly as strict as opening the record itself;
--   * an admin also keeps seeing deleted tasks and deals, which they could
--     see while they existed.
-- Entries about deleted records the viewer can't vouch for are hidden.
--
-- Safe to apply in any order after 20261011000000 and to re-apply.

create or replace function public.can_view_activity_entry(
  p_entity_type text,
  p_entity_id text,
  p_actor_id uuid
)
returns boolean
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_id uuid := public.try_uuid(p_entity_id);
  v_role public.org_role := public.current_org_role();
begin
  if p_actor_id is not null and p_actor_id = auth.uid() then
    return true;
  end if;

  if v_role = 'owner' or public.is_platform_admin() then
    return true;
  end if;

  if v_role = 'admin' and p_entity_type in ('task', 'deal') then
    return true;
  end if;

  if v_id is null then
    return false;
  end if;

  -- One branch per type rather than a single CASE: each query is only
  -- planned when reached, so a table from a migration not yet applied
  -- (contact_groups, listing_document_links) can't break the others.
  if p_entity_type = 'client' then
    return exists (select 1 from public.clients where id = v_id);
  elsif p_entity_type = 'task' then
    return exists (select 1 from public.tasks where id = v_id);
  elsif p_entity_type = 'deal' then
    return exists (select 1 from public.deals where id = v_id);
  elsif p_entity_type = 'requirement' then
    return exists (select 1 from public.buyer_requirements where id = v_id);
  elsif p_entity_type = 'comment' then
    return exists (select 1 from public.comments where id = v_id);
  elsif p_entity_type = 'listing' then
    return exists (select 1 from public.listings where id = v_id);
  elsif p_entity_type = 'listing_document_link' then
    return exists (select 1 from public.listing_document_links where id = v_id);
  elsif p_entity_type = 'partner' then
    return exists (select 1 from public.partners where id = v_id);
  elsif p_entity_type = 'partner_review' then
    return exists (select 1 from public.partner_reviews where id = v_id);
  elsif p_entity_type = 'group' then
    return exists (select 1 from public.groups where id = v_id);
  elsif p_entity_type = 'contact_group' then
    return exists (select 1 from public.contact_groups where id = v_id);
  elsif p_entity_type = 'municipality_contact' then
    return exists (select 1 from public.municipality_contacts where id = v_id);
  elsif p_entity_type = 'request_template' then
    return exists (select 1 from public.request_templates where id = v_id);
  elsif p_entity_type = 'profile' then
    return exists (select 1 from public.profiles where id = v_id);
  end if;

  return false;
end;
$$;

grant execute on function public.can_view_activity_entry(text, text, uuid) to authenticated;

drop policy if exists "Members view activity in their organization" on public.activity_log;
create policy "Members view activity in their organization"
on public.activity_log for select
using (
  org_id = public.current_org_id()
  and public.can_view_activity_entry(entity_type, entity_id, actor_id)
);

-- ===========================================================================
-- 20261017010000_contact_photos_and_avatars_hardening.sql
-- ===========================================================================

-- Two loose ends found in the 2026-10-05 review.
--
-- 1) Contact photos were readable, replaceable and deletable by every member
--    of the agency: the storage policy only checked the organization folder.
--    Listing that folder handed any broker the photos of a colleague's
--    private clients. A photo now follows its contact: you can see it when
--    you can see the client or specialist, and change it when you may edit
--    them (a client's own broker; a specialist's author or the owner).
--    File names are "<org>/<contact id>-<timestamp>.<ext>", so the contact
--    is the first 36 characters of the file name.
--
-- 2) update_own_avatar_url accepted any text, so a profile picture could be
--    pointed at an outside address (a tracking pixel shown to every
--    colleague). It now only takes a public avatars-bucket link inside the
--    caller's own folder, or null.
--
-- Safe to apply in any order after 20261012010000 and to re-apply.

create or replace function public.contact_photo_contact_id(p_name text)
returns uuid
language sql
immutable
as $$
  select public.try_uuid(left(split_part(p_name, '/', 2), 36));
$$;

drop policy if exists "Members manage contact photos in their organization" on storage.objects;
drop policy if exists "Members view photos of contacts they can see" on storage.objects;
drop policy if exists "Editors upload photos of their contacts" on storage.objects;
drop policy if exists "Editors replace photos of their contacts" on storage.objects;
drop policy if exists "Editors delete photos of their contacts" on storage.objects;

create policy "Members view photos of contacts they can see"
on storage.objects for select
using (
  bucket_id = 'contact-photos'
  and (storage.foldername(objects.name))[1] = public.current_org_id()::text
  -- objects.name, qualified: inside the subqueries a bare "name" would be
  -- the partner's own name column.
  and (
    exists (select 1 from public.clients c where c.id = public.contact_photo_contact_id(objects.name))
    or exists (select 1 from public.partners p where p.id = public.contact_photo_contact_id(objects.name))
  )
);

create or replace function public.can_edit_contact_photo(p_name text)
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select
    (storage.foldername(p_name))[1] = public.current_org_id()::text
    and (
      exists (
        select 1 from public.clients c
        where c.id = public.contact_photo_contact_id(p_name)
          and c.org_id = public.current_org_id()
          and c.created_by = auth.uid()
      )
      or exists (
        select 1 from public.partners p
        where p.id = public.contact_photo_contact_id(p_name)
          and p.org_id = public.current_org_id()
          and (p.created_by = auth.uid() or public.current_org_role() = 'owner')
      )
    );
$$;

grant execute on function public.can_edit_contact_photo(text) to authenticated;

create policy "Editors upload photos of their contacts"
on storage.objects for insert
with check (bucket_id = 'contact-photos' and public.can_edit_contact_photo(name));

create policy "Editors replace photos of their contacts"
on storage.objects for update
using (bucket_id = 'contact-photos' and public.can_edit_contact_photo(name))
with check (bucket_id = 'contact-photos' and public.can_edit_contact_photo(name));

create policy "Editors delete photos of their contacts"
on storage.objects for delete
using (bucket_id = 'contact-photos' and public.can_edit_contact_photo(name));

create or replace function public.update_own_avatar_url(p_avatar_url text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_avatar_url is not null
     and (
       p_avatar_url !~ '^https?://'
       or position('/storage/v1/object/public/avatars/' || auth.uid()::text || '/' in p_avatar_url) = 0
       or position('..' in p_avatar_url) > 0
     ) then
    raise exception 'Netinkama nuotraukos nuoroda.';
  end if;

  update public.profiles set avatar_url = p_avatar_url where id = auth.uid();
end;
$$;

grant execute on function public.update_own_avatar_url(text) to authenticated;

-- ===========================================================================
-- 20261017020000_data_integrity_checks.sql
-- ===========================================================================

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

-- ===========================================================================
-- 20261017030000_group_members_same_org.sql
-- ===========================================================================

-- An owner or admin could put anyone into one of their task groups —
-- including a user of another agency, since only the group was checked,
-- not the person being added. A group member now has to belong to the
-- group's organization too (the same rule clients.shared_with follows).
--
-- Safe to apply in any order after 20261006000000 and to re-apply.

drop policy if exists "Owners and admins manage group memberships in their org" on public.group_members;
create policy "Owners and admins manage group memberships in their org"
on public.group_members for all
using (
  exists (
    select 1 from public.groups g
    where g.id = group_members.group_id
      and g.org_id = public.current_org_id()
  )
  and public.current_org_role() in ('owner', 'admin')
)
with check (
  exists (
    select 1 from public.groups g
    where g.id = group_members.group_id
      and g.org_id = public.current_org_id()
  )
  and public.current_org_role() in ('owner', 'admin')
  and public.is_current_org_member(group_members.user_id)
);

-- ===========================================================================
-- 20261017040000_performance_indexes.sql
-- ===========================================================================

-- Indexes for the columns the app filters and sorts by on every page, and
-- the ones row-level security checks on every row (created_by = auth.uid(),
-- group membership). Small tables don't notice; an agency with a few
-- thousand contacts and tasks does.
--
-- Foreign keys whose parent rows get deleted (a client, a listing, a
-- partner) also need an index on the referencing side, or each delete
-- scans the whole child table to set its references to null.
--
-- Plain (not CONCURRENTLY) so the file runs in the Supabase SQL editor;
-- on tables this size each takes well under a second.
-- Safe to apply in any order and to re-apply.

create index if not exists clients_org_created_idx on public.clients (org_id, created_at desc);
create index if not exists clients_created_by_idx on public.clients (created_by);

create index if not exists listings_org_updated_idx on public.listings (org_id, updated_at desc);
create index if not exists listings_created_by_idx on public.listings (created_by);
create index if not exists listings_sold_to_client_idx on public.listings (sold_to_client_id) where sold_to_client_id is not null;
create index if not exists listings_sold_requirement_idx on public.listings (sold_requirement_id) where sold_requirement_id is not null;

create index if not exists tasks_created_by_idx on public.tasks (created_by);
create index if not exists tasks_org_start_idx on public.tasks (org_id, start_time);

create index if not exists org_memberships_org_idx on public.org_memberships (org_id);
create index if not exists profiles_org_idx on public.profiles (org_id);

create index if not exists group_members_user_idx on public.group_members (user_id);
create index if not exists groups_org_idx on public.groups (org_id);

create index if not exists deals_client_idx on public.deals (client_id) where client_id is not null;
create index if not exists deals_created_by_idx on public.deals (created_by);

create index if not exists buyer_requirements_created_by_idx on public.buyer_requirements (created_by);
create index if not exists buyer_requirements_matched_listing_idx on public.buyer_requirements (matched_listing_id) where matched_listing_id is not null;

create index if not exists partners_org_name_idx on public.partners (org_id, name);
create index if not exists partner_reviews_partner_idx on public.partner_reviews (partner_id);
create index if not exists listing_service_items_partner_idx on public.listing_service_items (partner_id) where partner_id is not null;

create index if not exists request_templates_org_idx on public.request_templates (org_id);
create index if not exists comments_org_created_idx on public.comments (org_id, created_at desc);
create index if not exists task_google_events_user_idx on public.task_google_events (user_id);

-- ===========================================================================
-- 20261017050000_password_reset_rate_limit.sql
-- ===========================================================================

-- "Forgot password" mails were throttled in server memory only. On Vercel
-- every request may land on a different instance, each with an empty
-- memory, so the form could be used to flood someone's inbox.
--
-- One row per reset request (the address is stored hashed, never in
-- clear). Only the service-role client in the forgot-password action
-- touches this table: RLS is on and there are no policies at all.
--
-- Safe to apply in any order and to re-apply.

create table if not exists public.password_reset_requests (
  id bigint generated always as identity primary key,
  email_hash text not null,
  created_at timestamptz not null default now()
);

create index if not exists password_reset_requests_email_created_idx
  on public.password_reset_requests (email_hash, created_at desc);
create index if not exists password_reset_requests_created_idx
  on public.password_reset_requests (created_at desc);

alter table public.password_reset_requests enable row level security;
revoke all on public.password_reset_requests from anon, authenticated;

-- ===========================================================================
-- 20261018000000_merge_client_comment_threads.sql
-- ===========================================================================

-- A contact had two comment sections: its own comment (clients.comment —
-- the one shown in the contacts list, the edit form and the hover card)
-- and a separate thread of comments under it. Only the first stays.
--
-- Every note from the thread is appended to the contact's comment as
-- "YYYY-MM-DD · author: text", oldest first, so nothing written there is
-- lost. The thread rows themselves are left in place, untouched.
--
-- Safe to re-apply: a note whose text the comment already contains is
-- skipped, so running this twice doesn't duplicate anything.

do $merge_client_threads$
declare
  r record;
  v_line text;
begin
  for r in
    select
      c.entity_id,
      c.body,
      c.created_at,
      coalesce(nullif(trim(p.full_name), ''), p.email, 'Kolega') as author
    from public.comments c
    left join public.profiles p on p.id = c.created_by
    where c.entity_type = 'client'
    order by c.created_at, c.id
  loop
    v_line := to_char(r.created_at at time zone 'Europe/Vilnius', 'YYYY-MM-DD')
      || ' · ' || r.author || ': ' || r.body;

    update public.clients cl
    set comment = case
      when coalesce(trim(cl.comment), '') = '' then v_line
      else cl.comment || E'\n\n' || v_line
    end
    where cl.id = public.try_uuid(r.entity_id)
      and position(r.body in coalesce(cl.comment, '')) = 0;
  end loop;
end
$merge_client_threads$;

-- ===========================================================================
-- 20261019000000_task_completed_at.sql
-- ===========================================================================

-- When a task was marked done. The task list moves a task into the archive
-- two days after this, so "Visos" keeps showing only what is still in play.
--
-- Set by a trigger rather than by each server action, so every path that
-- changes the status — the quick-field RPC, the full edit form, the SQL
-- editor — stamps it the same way. Reopening a task clears it.

alter table public.tasks
  add column if not exists completed_at timestamptz;

-- Tasks finished before this column existed: updated_at is the closest
-- record of when that happened.
update public.tasks
set completed_at = updated_at
where status = 'done' and completed_at is null;

create or replace function public.set_task_completed_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status <> 'done' then
    new.completed_at := null;
  elsif tg_op = 'UPDATE' and old.status = 'done' then
    -- Still done: keep the original moment, whatever the update sent.
    new.completed_at := coalesce(old.completed_at, now());
  else
    new.completed_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists tasks_set_completed_at on public.tasks;
create trigger tasks_set_completed_at
before insert or update of status, completed_at on public.tasks
for each row execute function public.set_task_completed_at();
