-- Two loose ends found in the 2026-10-05 review.
--
-- 1) Contact photos were readable, replaceable and deletable by every member
--    of the agency: the storage policy only checked the organization folder.
--    Listing that folder handed any broker the photos of a colleague's
--    private clients. A photo now follows its contact: you can see it when
--    you can see the client or specialist, and change it when you may edit
--    them (a client's own broker; a specialist's author or the owner).
--    File names are "<org>/<contact id>-<timestamp>.<ext>", so the contact
--    is the first 36 characters of the file name.
--
-- 2) update_own_avatar_url accepted any text, so a profile picture could be
--    pointed at an outside address (a tracking pixel shown to every
--    colleague). It now only takes a public avatars-bucket link inside the
--    caller's own folder, or null.
--
-- Safe to apply in any order after 20261012010000 and to re-apply.

create or replace function public.contact_photo_contact_id(p_name text)
returns uuid
language sql
immutable
as $$
  select public.try_uuid(left(split_part(p_name, '/', 2), 36));
$$;

drop policy if exists "Members manage contact photos in their organization" on storage.objects;
drop policy if exists "Members view photos of contacts they can see" on storage.objects;
drop policy if exists "Editors upload photos of their contacts" on storage.objects;
drop policy if exists "Editors replace photos of their contacts" on storage.objects;
drop policy if exists "Editors delete photos of their contacts" on storage.objects;

create policy "Members view photos of contacts they can see"
on storage.objects for select
using (
  bucket_id = 'contact-photos'
  and (storage.foldername(objects.name))[1] = public.current_org_id()::text
  -- objects.name, qualified: inside the subqueries a bare "name" would be
  -- the partner's own name column.
  and (
    exists (select 1 from public.clients c where c.id = public.contact_photo_contact_id(objects.name))
    or exists (select 1 from public.partners p where p.id = public.contact_photo_contact_id(objects.name))
  )
);

create or replace function public.can_edit_contact_photo(p_name text)
returns boolean
language sql
stable
security invoker
set search_path = public
as $$
  select
    (storage.foldername(p_name))[1] = public.current_org_id()::text
    and (
      exists (
        select 1 from public.clients c
        where c.id = public.contact_photo_contact_id(p_name)
          and c.org_id = public.current_org_id()
          and c.created_by = auth.uid()
      )
      or exists (
        select 1 from public.partners p
        where p.id = public.contact_photo_contact_id(p_name)
          and p.org_id = public.current_org_id()
          and (p.created_by = auth.uid() or public.current_org_role() = 'owner')
      )
    );
$$;

grant execute on function public.can_edit_contact_photo(text) to authenticated;

create policy "Editors upload photos of their contacts"
on storage.objects for insert
with check (bucket_id = 'contact-photos' and public.can_edit_contact_photo(name));

create policy "Editors replace photos of their contacts"
on storage.objects for update
using (bucket_id = 'contact-photos' and public.can_edit_contact_photo(name))
with check (bucket_id = 'contact-photos' and public.can_edit_contact_photo(name));

create policy "Editors delete photos of their contacts"
on storage.objects for delete
using (bucket_id = 'contact-photos' and public.can_edit_contact_photo(name));

create or replace function public.update_own_avatar_url(p_avatar_url text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_avatar_url is not null
     and (
       p_avatar_url !~ '^https?://'
       or position('/storage/v1/object/public/avatars/' || auth.uid()::text || '/' in p_avatar_url) = 0
       or position('..' in p_avatar_url) > 0
     ) then
    raise exception 'Netinkama nuotraukos nuoroda.';
  end if;

  update public.profiles set avatar_url = p_avatar_url where id = auth.uid();
end;
$$;

grant execute on function public.update_own_avatar_url(text) to authenticated;
