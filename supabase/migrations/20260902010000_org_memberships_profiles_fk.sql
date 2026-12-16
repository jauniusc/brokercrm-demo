-- The admin org-detail page embeds `profiles` from `org_memberships`
-- (org_memberships -> profiles) to show each member's email. PostgREST can
-- only auto-discover that join via an explicit foreign key — the existing
-- user_id -> auth.users(id) FK doesn't help it find profiles, since
-- profiles isn't reachable from auth.users through a declared FK either.
-- Add a second FK on the same column pointing at profiles(id) (which is
-- always in sync with auth.users.id via the profile-creation trigger), so
-- the embed resolves instead of silently returning nothing.

alter table public.org_memberships
  add constraint org_memberships_user_id_profiles_fkey
  foreign key (user_id) references public.profiles (id) on delete cascade;
