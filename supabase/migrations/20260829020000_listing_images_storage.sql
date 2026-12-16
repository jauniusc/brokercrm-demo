-- Storage bucket for listing photos, scoped to an organization by path
-- convention: <org_id>/<listing_id>/<file>.

insert into storage.buckets (id, name, public)
values ('listing-images', 'listing-images', false)
on conflict (id) do nothing;

create policy "Platform admins manage all listing images"
on storage.objects for all
using (bucket_id = 'listing-images' and public.is_platform_admin())
with check (bucket_id = 'listing-images' and public.is_platform_admin());

create policy "Members manage listing images in their organization"
on storage.objects for all
using (
  bucket_id = 'listing-images'
  and (storage.foldername(name))[1] = public.current_org_id()::text
)
with check (
  bucket_id = 'listing-images'
  and (storage.foldername(name))[1] = public.current_org_id()::text
);
