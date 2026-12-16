-- Replace the blanket "share with whole org" toggle with a specific list of
-- brokers the client is shared with.

drop policy "Members view their own or shared clients in their organization" on public.clients;

alter table public.clients drop column is_shared;
alter table public.clients add column shared_with uuid[];

create policy "Members view their own or shared clients in their organization"
on public.clients for select
using (
  org_id = public.current_org_id()
  and (created_by = auth.uid() or auth.uid() = any (shared_with))
);
