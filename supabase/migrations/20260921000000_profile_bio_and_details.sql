-- Broker profile enrichment: a short bio, contact phone, property-type
-- specializations, spoken languages, and a few self-reported client
-- testimonials — shown on hover wherever a member's avatar/name appears.
alter table public.profiles
  add column bio text,
  add column phone text,
  add column specializations text[],
  add column languages text[],
  add column testimonials jsonb;

-- Self-service update, mirroring update_own_full_name / update_own_avatar_url:
-- a SECURITY DEFINER RPC scoped to auth.uid() rather than a broad
-- self-UPDATE policy, so a user still can't touch role/org_id/etc.
create or replace function public.update_own_profile_details(
  p_bio text,
  p_phone text,
  p_specializations text[],
  p_languages text[],
  p_testimonials jsonb
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles
  set
    bio = p_bio,
    phone = p_phone,
    specializations = p_specializations,
    languages = p_languages,
    testimonials = p_testimonials
  where id = auth.uid();
end;
$$;

grant execute on function public.update_own_profile_details(text, text, text[], text[], jsonb) to authenticated;
