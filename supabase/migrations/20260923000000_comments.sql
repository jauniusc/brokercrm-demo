-- Generic comment threads, reusable across tasks, listings, clients, and
-- documents (documents have no table of their own — they're files in
-- Storage — so entity_id there is the storage path, not a uuid).
create table public.comments (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  entity_type text not null check (entity_type in ('task', 'listing', 'client', 'document')),
  entity_id text not null,
  created_by uuid references auth.users (id) on delete set null,
  body text not null,
  created_at timestamptz not null default now()
);

create index comments_entity_idx on public.comments (entity_type, entity_id);

alter table public.comments enable row level security;

create policy "Platform admins manage all comments"
on public.comments for all
using (public.is_platform_admin())
with check (public.is_platform_admin());

-- Comments are an internal collaboration tool — any org member can read
-- and add them, same trust level as e.g. task titles. Only the author (or
-- an owner) can delete one.
create policy "Members view comments in their organization"
on public.comments for select
using (org_id = public.current_org_id());

create policy "Members add comments in their organization"
on public.comments for insert
with check (org_id = public.current_org_id() and created_by = auth.uid());

create policy "Authors and owners delete comments"
on public.comments for delete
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
