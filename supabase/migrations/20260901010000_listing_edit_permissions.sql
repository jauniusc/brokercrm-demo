-- Every organization member can still view every listing, but editing
-- (including photos and the public share link) is now restricted to the
-- listing's creator, plus whichever other brokers the creator explicitly
-- grants edit access to.

alter table public.listings add column editor_ids uuid[];

drop policy "Members manage listings in their organization" on public.listings;

create policy "Members view listings in their organization"
on public.listings for select
using (org_id = public.current_org_id());

create policy "Members create listings in their organization"
on public.listings for insert
with check (org_id = public.current_org_id() and created_by = auth.uid());

create policy "Owners and editors update their listings"
on public.listings for update
using (
  org_id = public.current_org_id()
  and (created_by = auth.uid() or auth.uid() = any (editor_ids))
)
with check (
  org_id = public.current_org_id()
  and (created_by = auth.uid() or auth.uid() = any (editor_ids))
);

create policy "Owners delete their listings"
on public.listings for delete
using (org_id = public.current_org_id() and created_by = auth.uid());

-- Storage: photo uploads/edits follow the same owner-or-editor rule; viewing
-- stays open to the whole organization (plus the existing public-link policy).

drop policy "Members manage listing images in their organization" on storage.objects;

create policy "Members view listing images in their organization"
on storage.objects for select
using (
  bucket_id = 'listing-images'
  and (storage.foldername(name))[1] = public.current_org_id()::text
);

create policy "Owners and editors add listing images"
on storage.objects for insert
with check (
  bucket_id = 'listing-images'
  and exists (
    select 1 from public.listings l
    where l.id::text = (storage.foldername(name))[2]
      and l.org_id = public.current_org_id()
      and (l.created_by = auth.uid() or auth.uid() = any (l.editor_ids))
  )
);

create policy "Owners and editors update listing images"
on storage.objects for update
using (
  bucket_id = 'listing-images'
  and exists (
    select 1 from public.listings l
    where l.id::text = (storage.foldername(name))[2]
      and l.org_id = public.current_org_id()
      and (l.created_by = auth.uid() or auth.uid() = any (l.editor_ids))
  )
);

create policy "Owners and editors delete listing images"
on storage.objects for delete
using (
  bucket_id = 'listing-images'
  and exists (
    select 1 from public.listings l
    where l.id::text = (storage.foldername(name))[2]
      and l.org_id = public.current_org_id()
      and (l.created_by = auth.uid() or auth.uid() = any (l.editor_ids))
  )
);
