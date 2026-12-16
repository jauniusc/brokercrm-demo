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
