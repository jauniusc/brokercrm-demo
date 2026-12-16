-- A broker's own sign-off, appended to every listing description the AI
-- writes (src/app/dashboard/listings/ai-actions.ts). Empty means the AI
-- falls back to the broker's name, phone and email.
alter table public.profiles
  add column listing_signature text;

-- Same scoped SECURITY DEFINER pattern as update_own_profile_details: a
-- user can set only their own signature, nothing else on the row.
create or replace function public.update_own_listing_signature(p_signature text)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles
  set listing_signature = left(p_signature, 1000)
  where id = auth.uid();
end;
$$;

grant execute on function public.update_own_listing_signature(text) to authenticated;
