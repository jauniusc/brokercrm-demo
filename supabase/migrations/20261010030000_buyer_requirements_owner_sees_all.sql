-- buyer_requirements was documented as following "the same ownership/sharing
-- model as clients" but never got the owner-sees-all exception clients got
-- in 20261006000000. Bringing it in line.

drop policy if exists "Members view their own or shared buyer requirements" on public.buyer_requirements;

create policy "Members view own or shared buyer requirements; owners view all"
on public.buyer_requirements for select
using (
  org_id = public.current_org_id()
  and (
    created_by = auth.uid()
    or is_shared
    or public.current_org_role() = 'owner'
  )
);
