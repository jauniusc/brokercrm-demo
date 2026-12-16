-- profiles had no self-UPDATE RLS policy at all (only "Platform admins
-- manage all profiles" covers UPDATE) — every "save name" from Settings
-- was silently a no-op. Route self-edits through narrowly-scoped RPCs
-- instead of a broad self-UPDATE policy, so a user can't also rewrite
-- their own role, org_id, or is_platform_admin flag.
create or replace function public.update_own_full_name(p_full_name text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles set full_name = p_full_name where id = auth.uid();
end;
$$;

grant execute on function public.update_own_full_name(text) to authenticated;

create or replace function public.update_own_avatar_url(p_avatar_url text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles set avatar_url = p_avatar_url where id = auth.uid();
end;
$$;

grant execute on function public.update_own_avatar_url(text) to authenticated;

-- Let platform admins upload/replace a photo on someone else's behalf from
-- the admin panel — the existing "own folder only" avatars policy blocks
-- writing into another user's folder.
create policy "Platform admins manage all avatars"
on storage.objects for all
using (bucket_id = 'avatars' and public.is_platform_admin())
with check (bucket_id = 'avatars' and public.is_platform_admin());
