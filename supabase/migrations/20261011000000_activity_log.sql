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
