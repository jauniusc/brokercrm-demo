-- Members could SELECT their org row (including feed_token) but there was
-- no UPDATE policy at all for non-platform-admins, so rotating the feed
-- token from the app would silently no-op (0 rows, no error) for every
-- regular org member — the same PGRST116 trap fixed for tasks earlier.
-- Scope the ability to rotate it to owner/admin, consistent with other
-- org-wide settings.
create policy "Owners and admins update their organization"
on public.organizations for update
using (
  id = public.current_org_id()
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.org_id = public.current_org_id() and p.role in ('owner', 'admin')
  )
)
with check (
  id = public.current_org_id()
  and exists (
    select 1 from public.profiles p
    where p.id = auth.uid() and p.org_id = public.current_org_id() and p.role in ('owner', 'admin')
  )
);
