-- Google Calendar connection per account. Tokens are written/cleared only
-- through security-definer functions (not a broad UPDATE policy on
-- profiles), so a user can manage their own calendar connection without
-- being able to touch other columns on their profile row (like
-- is_platform_admin).

alter table public.profiles
  add column google_access_token text,
  add column google_refresh_token text,
  add column google_token_expiry timestamptz;

create or replace function public.set_google_calendar_tokens(
  access_token text,
  refresh_token text,
  expiry timestamptz
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles
  set google_access_token = access_token,
      google_refresh_token = coalesce(refresh_token, google_refresh_token),
      google_token_expiry = expiry
  where id = auth.uid();
end;
$$;

grant execute on function public.set_google_calendar_tokens(text, text, timestamptz) to authenticated;

create or replace function public.clear_google_calendar_tokens()
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.profiles
  set google_access_token = null,
      google_refresh_token = null,
      google_token_expiry = null
  where id = auth.uid();
end;
$$;

grant execute on function public.clear_google_calendar_tokens() to authenticated;
