-- Profile display name + avatar photo, and a per-listing document library
-- (RC išrašas, sutartys, planai, etc.) stored the same way listing photos
-- already are: one bucket, folder-scoped RLS, no extra metadata table.

alter table public.profiles
  add column if not exists full_name text,
  add column if not exists avatar_url text;

-- Avatars bucket is public (low-sensitivity profile photos) so avatar_url
-- can store a stable public URL with no signed-url refresh needed. Path
-- convention: <user_id>/<filename> — each user manages only their own.
insert into storage.buckets (id, name, public)
values ('avatars', 'avatars', true)
on conflict (id) do nothing;

create policy "Users manage their own avatar"
on storage.objects for all
using (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
)
with check (
  bucket_id = 'avatars'
  and (storage.foldername(name))[1] = auth.uid()::text
);

-- Listing documents bucket, scoped the same way as listing-images: any
-- member of the org can manage documents under their org's folder. Path
-- convention: <org_id>/<listing_id>/<category>.<ext> — a fixed filename
-- per category means re-uploading just overwrites (upsert), so no separate
-- metadata table is needed to track "current" vs "old" versions.
insert into storage.buckets (id, name, public)
values ('listing-documents', 'listing-documents', false)
on conflict (id) do nothing;

create policy "Platform admins manage all listing documents"
on storage.objects for all
using (bucket_id = 'listing-documents' and public.is_platform_admin())
with check (bucket_id = 'listing-documents' and public.is_platform_admin());

create policy "Members manage listing documents in their organization"
on storage.objects for all
using (
  bucket_id = 'listing-documents'
  and (storage.foldername(name))[1] = public.current_org_id()::text
)
with check (
  bucket_id = 'listing-documents'
  and (storage.foldername(name))[1] = public.current_org_id()::text
);
