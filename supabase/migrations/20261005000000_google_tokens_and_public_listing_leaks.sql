-- Two leaks found in the 2026-09-10 audit.
--
-- 1) Google Calendar OAuth tokens lived on public.profiles, and the
--    "Members can view colleagues in their organization" policy lets every
--    org member SELECT every column of a colleague's row — so any member
--    could read a colleague's access/refresh token from the browser and act
--    on their Google Calendar. RLS can't hide columns, so the tokens move to
--    their own table with no SELECT policy at all: only the security-definer
--    functions below and the server-side service-role client can touch them.
--
-- 2) "Anyone can view a listing via its public link" was
--    `using (public_token is not null)` — it never compared the token, so an
--    anonymous request (or another org's member) could list every publicly
--    shared listing across all orgs, hidden house/apartment numbers
--    included, plus their photos via the matching storage policy. The public
--    /l/[token] page now reads server-side with the service-role client,
--    filtered by the exact token, so both policies are simply dropped.

create table public.user_google_tokens (
  user_id uuid primary key references auth.users (id) on delete cascade,
  access_token text,
  refresh_token text,
  token_expiry timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.user_google_tokens enable row level security;

-- Deliberately no policies: authenticated/anon get nothing even if a grant
-- slips through, and the revoke makes that explicit.
revoke all on public.user_google_tokens from anon, authenticated;

insert into public.user_google_tokens (user_id, access_token, refresh_token, token_expiry)
select id, google_access_token, google_refresh_token, google_token_expiry
from public.profiles
where google_refresh_token is not null
on conflict (user_id) do nothing;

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
  if auth.uid() is null then
    raise exception 'Not authenticated';
  end if;

  insert into public.user_google_tokens as t (user_id, access_token, refresh_token, token_expiry, updated_at)
  values (
    auth.uid(),
    set_google_calendar_tokens.access_token,
    set_google_calendar_tokens.refresh_token,
    set_google_calendar_tokens.expiry,
    now()
  )
  on conflict (user_id) do update
    set access_token = excluded.access_token,
        refresh_token = coalesce(excluded.refresh_token, t.refresh_token),
        token_expiry = excluded.token_expiry,
        updated_at = now();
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
  delete from public.user_google_tokens where user_id = auth.uid();
end;
$$;

grant execute on function public.clear_google_calendar_tokens() to authenticated;

-- Settings page only needs to know *whether* the signed-in user is
-- connected, never the token itself.
create or replace function public.google_calendar_connected()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.user_google_tokens
    where user_id = auth.uid() and refresh_token is not null
  );
$$;

grant execute on function public.google_calendar_connected() to authenticated;

alter table public.profiles
  drop column if exists google_access_token,
  drop column if exists google_refresh_token,
  drop column if exists google_token_expiry;

drop policy if exists "Anyone can view a listing via its public link" on public.listings;
drop policy if exists "Anyone can view images of publicly shared listings" on storage.objects;
