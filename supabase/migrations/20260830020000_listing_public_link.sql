-- Public, read-only share links for listings (e.g. to send to a client).

alter table public.listings add column public_token uuid unique;

create policy "Anyone can view a listing via its public link"
on public.listings for select
using (public_token is not null);

create policy "Anyone can view images of publicly shared listings"
on storage.objects for select
using (
  bucket_id = 'listing-images'
  and exists (
    select 1 from public.listings l
    where l.id::text = (storage.foldername(name))[2]
      and l.public_token is not null
  )
);
