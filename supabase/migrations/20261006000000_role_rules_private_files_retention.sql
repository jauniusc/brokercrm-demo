-- Role and privacy rules agreed on 2026-09-10, plus the file/retention
-- holes found in that day's audit.
--
--   * Owner sees every client in the agency; admin and agents see their own
--     plus the ones shared with them.
--   * Owner and admin see every task (admin used to be able to edit tasks
--     it couldn't even see).
--   * Colleagues are resolved through org_memberships, not through whichever
--     org a person currently has active — a member of two agencies used to
--     vanish from the other one (no name, can't be assigned a task).
--   * Comments follow the visibility of the thing they're on; previously a
--     comment about a private client was readable by the whole agency.
--   * Task attachments follow the task's visibility; listing documents are
--     limited to the listing's creator and editors and are never overwritten
--     in place.
--   * A listing and its documents are kept for 8 years from the listing's
--     creation — enforced in the database, not just in a server action that
--     could be sidestepped by un-archiving first.
--   * When a user account is deleted, their tasks and groups stay (they used
--     to be cascade-deleted).
--   * Google Calendar events are tracked per user, so a task can be pushed to
--     its assignees' calendars too, not only the creator's.

-- ---------------------------------------------------------------------------
-- Helpers (security definer so policies can call them without recursing
-- through RLS on the tables they read).
-- ---------------------------------------------------------------------------

create or replace function public.current_org_role()
returns public.org_role
language sql
stable
security definer
set search_path = public
as $$
  select m.role
  from public.org_memberships m
  where m.user_id = auth.uid() and m.org_id = public.current_org_id();
$$;

grant execute on function public.current_org_role() to authenticated;

create or replace function public.is_current_org_member(p_user_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.org_memberships m
    where m.user_id = p_user_id and m.org_id = public.current_org_id()
  );
$$;

create or replace function public.all_current_org_members(p_user_ids uuid[])
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select not exists (
    select 1
    from unnest(coalesce(p_user_ids, '{}'::uuid[])) as u(id)
    where not public.is_current_org_member(u.id)
  );
$$;

create or replace function public.try_uuid(p_value text)
returns uuid
language sql
immutable
as $$
  select case
    when p_value ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$'
      then p_value::uuid
  end;
$$;

create or replace function public.client_in_current_org(p_client_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.clients
    where id = p_client_id and org_id = public.current_org_id()
  );
$$;

create or replace function public.listing_in_current_org(p_listing_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.listings
    where id = p_listing_id and org_id = public.current_org_id()
  );
$$;

create or replace function public.can_edit_listing(p_listing_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.listings l
    where l.id = p_listing_id
      and l.org_id = public.current_org_id()
      and (l.created_by = auth.uid() or auth.uid() = any (l.editor_ids))
  );
$$;

grant execute on function public.can_edit_listing(uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Profiles: colleagues via membership.
-- ---------------------------------------------------------------------------

drop policy if exists "Members can view colleagues in their organization" on public.profiles;

create policy "Members view colleagues in their active organization"
on public.profiles for select
using (public.is_current_org_member(profiles.id));

-- Member lists (assignee pickers, sharing, groups) are built from
-- memberships now, so members need to see who else belongs to their
-- active organization — previously only their own membership row.
create policy "Members view memberships of their active organization"
on public.org_memberships for select
using (org_id = public.current_org_id());

-- ---------------------------------------------------------------------------
-- Tasks.
-- ---------------------------------------------------------------------------

drop policy if exists "Members view their own, shared, or group tasks, owners view all" on public.tasks;
drop policy if exists "Members create tasks in their organization" on public.tasks;
drop policy if exists "Creators and owners update tasks" on public.tasks;
drop policy if exists "Creators and owners delete tasks" on public.tasks;

create policy "Members view own, assigned, shared or group tasks; owners and admins view all"
on public.tasks for select
using (
  org_id = public.current_org_id()
  and (
    created_by = auth.uid()
    or auth.uid() = any (assigned_to)
    or auth.uid() = any (shared_with)
    or (
      assigned_group_id is not null
      and exists (
        select 1 from public.group_members gm
        where gm.group_id = tasks.assigned_group_id and gm.user_id = auth.uid()
      )
    )
    or public.current_org_role() in ('owner', 'admin')
  )
);

create policy "Members create tasks in their organization"
on public.tasks for insert
with check (
  org_id = public.current_org_id()
  and created_by = auth.uid()
  and public.all_current_org_members(assigned_to)
  and public.all_current_org_members(shared_with)
  and (
    assigned_group_id is null
    or exists (
      select 1 from public.groups g
      where g.id = assigned_group_id and g.org_id = public.current_org_id()
    )
  )
  and (client_id is null or public.client_in_current_org(client_id))
  and (listing_id is null or public.listing_in_current_org(listing_id))
  and (
    (assigned_to = array[auth.uid()] and assigned_group_id is null)
    or public.current_org_role() in ('owner', 'admin')
  )
);

create policy "Creators, owners and admins update tasks"
on public.tasks for update
using (
  org_id = public.current_org_id()
  and (created_by = auth.uid() or public.current_org_role() in ('owner', 'admin'))
)
with check (
  org_id = public.current_org_id()
  and (created_by = auth.uid() or public.current_org_role() in ('owner', 'admin'))
  and public.all_current_org_members(assigned_to)
  and public.all_current_org_members(shared_with)
  and (
    assigned_group_id is null
    or exists (
      select 1 from public.groups g
      where g.id = assigned_group_id and g.org_id = public.current_org_id()
    )
  )
  and (client_id is null or public.client_in_current_org(client_id))
  and (listing_id is null or public.listing_in_current_org(listing_id))
  and (
    (assigned_to = array[auth.uid()] and assigned_group_id is null)
    or public.current_org_role() in ('owner', 'admin')
  )
);

create policy "Creators, owners and admins delete tasks"
on public.tasks for delete
using (
  org_id = public.current_org_id()
  and (created_by = auth.uid() or public.current_org_role() in ('owner', 'admin'))
);

create or replace function public.update_task_quick_fields(
  p_task_id uuid,
  p_status text default null,
  p_priority text default null,
  p_term text default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org_id uuid;
  v_created_by uuid;
  v_assigned_to uuid[];
  v_assigned_group_id uuid;
begin
  select org_id, created_by, assigned_to, assigned_group_id
  into v_org_id, v_created_by, v_assigned_to, v_assigned_group_id
  from public.tasks
  where id = p_task_id;

  if v_org_id is null or v_org_id <> public.current_org_id() then
    raise exception 'Task not found';
  end if;

  if not (
    v_created_by = auth.uid()
    or auth.uid() = any (v_assigned_to)
    or (
      v_assigned_group_id is not null
      and exists (
        select 1 from public.group_members gm
        where gm.group_id = v_assigned_group_id and gm.user_id = auth.uid()
      )
    )
    or public.current_org_role() in ('owner', 'admin')
  ) then
    raise exception 'Not authorized to update this task';
  end if;

  update public.tasks set
    status = coalesce(p_status, status),
    priority = coalesce(p_priority, priority),
    term = coalesce(p_term, term)
  where id = p_task_id;
end;
$$;

-- A departed user's tasks and groups stay put.
alter table public.tasks alter column created_by drop not null;
alter table public.tasks drop constraint if exists tasks_created_by_fkey;
alter table public.tasks
  add constraint tasks_created_by_fkey
  foreign key (created_by) references auth.users (id) on delete set null;

alter table public.groups alter column created_by drop not null;
alter table public.groups drop constraint if exists groups_created_by_fkey;
alter table public.groups
  add constraint groups_created_by_fkey
  foreign key (created_by) references auth.users (id) on delete set null;

-- Per-user Google Calendar events (creator and each individual assignee).
-- Service-role only, like user_google_tokens.
create table public.task_google_events (
  task_id uuid not null references public.tasks (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  google_event_id text not null,
  primary key (task_id, user_id)
);

alter table public.task_google_events enable row level security;
revoke all on public.task_google_events from anon, authenticated;

insert into public.task_google_events (task_id, user_id, google_event_id)
select id, created_by, google_event_id
from public.tasks
where google_event_id is not null and created_by is not null
on conflict do nothing;

alter table public.tasks drop column if exists google_event_id;

-- ---------------------------------------------------------------------------
-- Clients: owner sees all.
-- ---------------------------------------------------------------------------

drop policy if exists "Members view their own or shared clients in their organization" on public.clients;
drop policy if exists "Members create clients in their organization" on public.clients;
drop policy if exists "Members update their own clients" on public.clients;

create policy "Members view own or shared clients; owners view all"
on public.clients for select
using (
  org_id = public.current_org_id()
  and (
    created_by = auth.uid()
    or auth.uid() = any (shared_with)
    or public.current_org_role() = 'owner'
  )
);

create policy "Members create clients in their organization"
on public.clients for insert
with check (
  org_id = public.current_org_id()
  and created_by = auth.uid()
  and public.all_current_org_members(shared_with)
);

create policy "Members update their own clients"
on public.clients for update
using (org_id = public.current_org_id() and created_by = auth.uid())
with check (
  org_id = public.current_org_id()
  and created_by = auth.uid()
  and public.all_current_org_members(shared_with)
);

-- ---------------------------------------------------------------------------
-- Comments follow the visibility of what they're attached to.
-- ---------------------------------------------------------------------------

-- Security invoker on purpose: the lookups below go through the caller's
-- own RLS on tasks/clients/listings.
create or replace function public.can_view_comment_entity(p_entity_type text, p_entity_id text)
returns boolean
language plpgsql
stable
security invoker
set search_path = public
as $$
begin
  if p_entity_type = 'task' then
    return exists (select 1 from public.tasks where id = public.try_uuid(p_entity_id));
  elsif p_entity_type = 'client' then
    return exists (select 1 from public.clients where id = public.try_uuid(p_entity_id));
  elsif p_entity_type = 'listing' then
    return exists (select 1 from public.listings where id = public.try_uuid(p_entity_id));
  elsif p_entity_type = 'document' then
    -- Listing documents are keyed "<listing_id>:<category>", task
    -- attachments by their storage path "<org_id>/<task_id>/<file>".
    if position(':' in p_entity_id) > 0 then
      return public.can_edit_listing(public.try_uuid(split_part(p_entity_id, ':', 1)));
    end if;
    return exists (
      select 1 from public.tasks
      where id = public.try_uuid(split_part(p_entity_id, '/', 2))
    );
  end if;

  return false;
end;
$$;

drop policy if exists "Members view comments in their organization" on public.comments;
drop policy if exists "Members add comments in their organization" on public.comments;

create policy "Members view comments on things they can see"
on public.comments for select
using (
  org_id = public.current_org_id()
  and public.can_view_comment_entity(entity_type, entity_id)
);

create policy "Members comment on things they can see"
on public.comments for insert
with check (
  org_id = public.current_org_id()
  and created_by = auth.uid()
  and public.can_view_comment_entity(entity_type, entity_id)
);

-- ---------------------------------------------------------------------------
-- Task attachments follow task visibility.
-- ---------------------------------------------------------------------------

drop policy if exists "Members manage task attachments in their organization" on storage.objects;

create policy "Task viewers read task attachments"
on storage.objects for select
using (
  bucket_id = 'task-attachments'
  and (storage.foldername(name))[1] = public.current_org_id()::text
  and exists (
    select 1 from public.tasks t
    where t.id = public.try_uuid((storage.foldername(name))[2])
  )
);

create policy "Task viewers add task attachments"
on storage.objects for insert
with check (
  bucket_id = 'task-attachments'
  and (storage.foldername(name))[1] = public.current_org_id()::text
  and exists (
    select 1 from public.tasks t
    where t.id = public.try_uuid((storage.foldername(name))[2])
  )
);

create policy "Task creators, assignees, owners and admins delete task attachments"
on storage.objects for delete
using (
  bucket_id = 'task-attachments'
  and (storage.foldername(name))[1] = public.current_org_id()::text
  and exists (
    select 1 from public.tasks t
    where t.id = public.try_uuid((storage.foldername(name))[2])
      and (
        t.created_by = auth.uid()
        or auth.uid() = any (t.assigned_to)
        or public.current_org_role() in ('owner', 'admin')
      )
  )
);

-- ---------------------------------------------------------------------------
-- Listing retention: 8 years from creation.
-- ---------------------------------------------------------------------------

create or replace function public.listing_retention_over(p_listing_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select created_at + interval '8 years' <= now() from public.listings where id = p_listing_id),
    true
  );
$$;

-- Applies to end users only. Service-role maintenance (e.g. a platform
-- admin deleting a whole organization) is not blocked.
create or replace function public.enforce_listing_retention()
returns trigger
language plpgsql
as $$
begin
  if current_user in ('authenticated', 'anon')
     and old.created_at + interval '8 years' > now() then
    raise exception 'Skelbimą ir jo dokumentus reikia saugoti iki %.',
      to_char(old.created_at + interval '8 years', 'YYYY-MM-DD')
      using errcode = 'P0001';
  end if;

  return old;
end;
$$;

drop trigger if exists listings_enforce_retention on public.listings;

create trigger listings_enforce_retention
before delete on public.listings
for each row execute function public.enforce_listing_retention();

-- ---------------------------------------------------------------------------
-- Listing documents: creator/editors only, never overwritten, deletable
-- only once retention is over.
-- ---------------------------------------------------------------------------

drop policy if exists "Members manage listing documents in their organization" on storage.objects;

create policy "Listing editors read listing documents"
on storage.objects for select
using (
  bucket_id = 'listing-documents'
  and (storage.foldername(name))[1] = public.current_org_id()::text
  and public.can_edit_listing(public.try_uuid((storage.foldername(name))[2]))
);

create policy "Listing editors add listing documents"
on storage.objects for insert
with check (
  bucket_id = 'listing-documents'
  and (storage.foldername(name))[1] = public.current_org_id()::text
  and public.can_edit_listing(public.try_uuid((storage.foldername(name))[2]))
);

-- No UPDATE policy on purpose: a newer version is uploaded as a new file.

create policy "Listing editors delete documents after retention"
on storage.objects for delete
using (
  bucket_id = 'listing-documents'
  and (storage.foldername(name))[1] = public.current_org_id()::text
  and public.can_edit_listing(public.try_uuid((storage.foldername(name))[2]))
  and public.listing_retention_over(public.try_uuid((storage.foldername(name))[2]))
);
