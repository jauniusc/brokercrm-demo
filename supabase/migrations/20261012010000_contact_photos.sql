-- A photo for a client or a specialist, so a broker recognises who a task
-- is about at a glance. Without one the interface falls back to initials,
-- so a photo is always optional.
--
-- The bucket is private (unlike avatars): these are the agency's customers,
-- and their pictures are read through short-lived signed URLs only by
-- members of the organization that owns the record.
alter table public.clients add column if not exists photo_path text;
alter table public.partners add column if not exists photo_path text;

insert into storage.buckets (id, name, public)
values ('contact-photos', 'contact-photos', false)
on conflict (id) do nothing;

update storage.buckets set
  file_size_limit = 5242880, -- 5 MB
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
where id = 'contact-photos';

drop policy if exists "Platform admins manage all contact photos" on storage.objects;
create policy "Platform admins manage all contact photos"
on storage.objects for all
using (bucket_id = 'contact-photos' and public.is_platform_admin())
with check (bucket_id = 'contact-photos' and public.is_platform_admin());

-- Path convention: <org_id>/<contact_id>-<timestamp>.<ext>, scoped by org
-- the same way listing images and task attachments already are.
drop policy if exists "Members manage contact photos in their organization" on storage.objects;
create policy "Members manage contact photos in their organization"
on storage.objects for all
using (
  bucket_id = 'contact-photos'
  and (storage.foldername(name))[1] = public.current_org_id()::text
)
with check (
  bucket_id = 'contact-photos'
  and (storage.foldername(name))[1] = public.current_org_id()::text
);
