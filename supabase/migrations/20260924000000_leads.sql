-- Incoming inquiries ("nauji klientai/užklausos") — a lightweight pipeline
-- ahead of a full client record, so a phone call or website form submission
-- has somewhere to land before it's qualified into a real client.
create table public.leads (
  id uuid primary key default gen_random_uuid(),
  org_id uuid not null references public.organizations (id) on delete cascade,
  created_by uuid references auth.users (id) on delete set null,
  assigned_to uuid references auth.users (id) on delete set null,

  full_name text not null,
  phone text,
  email text,
  source text,
  message text,

  status text not null default 'new' check (status in ('new', 'contacted', 'qualified', 'converted', 'rejected')),
  converted_client_id uuid references public.clients (id) on delete set null,

  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create trigger leads_set_updated_at
before update on public.leads
for each row execute function public.set_updated_at();

alter table public.leads enable row level security;

create policy "Platform admins manage all leads"
on public.leads for all
using (public.is_platform_admin())
with check (public.is_platform_admin());

create policy "Members view leads in their organization"
on public.leads for select
using (org_id = public.current_org_id());

create policy "Members create leads in their organization"
on public.leads for insert
with check (org_id = public.current_org_id() and created_by = auth.uid());

create policy "Members update leads in their organization"
on public.leads for update
using (org_id = public.current_org_id())
with check (org_id = public.current_org_id());

create policy "Creators and owners delete leads"
on public.leads for delete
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
