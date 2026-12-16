-- The AI listing-autofill cooldown was kept in an in-memory Map, which is
-- useless on Vercel's serverless model — concurrent requests land on
-- different instances, each with its own empty map, so there was no real
-- limit on how many (paid, per-call) Gemini requests a user could fire.
-- This backs the cooldown and a real daily cap with a row per request.

create table public.ai_fill_requests (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  org_id uuid not null references public.organizations (id) on delete cascade,
  created_at timestamptz not null default now()
);

create index ai_fill_requests_user_created_idx
  on public.ai_fill_requests (user_id, created_at desc);

alter table public.ai_fill_requests enable row level security;

-- No direct table access — everything goes through the function below,
-- which runs as its definer and only ever acts on the caller's own uid.
revoke all on public.ai_fill_requests from anon, authenticated;

-- Atomically checks the per-user cooldown and daily cap, and records the
-- request if it's allowed — one round trip, so there's no gap between
-- checking and recording for a single caller to race.
create or replace function public.check_and_record_ai_request(
  p_cooldown_seconds int,
  p_daily_limit int
)
returns table (allowed boolean, wait_seconds int, daily_remaining int)
language plpgsql
security definer
set search_path = public
as $$
declare
  v_user uuid := auth.uid();
  v_org uuid := public.current_org_id();
  v_last timestamptz;
  v_count_today int;
begin
  if v_user is null or v_org is null then
    return query select false, 0, 0;
    return;
  end if;

  select created_at into v_last
  from public.ai_fill_requests
  where user_id = v_user
  order by created_at desc
  limit 1;

  if v_last is not null and v_last + make_interval(secs => p_cooldown_seconds) > now() then
    return query select
      false,
      greatest(1, ceil(extract(epoch from (v_last + make_interval(secs => p_cooldown_seconds) - now())))::int),
      0;
    return;
  end if;

  select count(*) into v_count_today
  from public.ai_fill_requests
  where user_id = v_user and created_at > now() - interval '1 day';

  if v_count_today >= p_daily_limit then
    return query select false, 0, 0;
    return;
  end if;

  insert into public.ai_fill_requests (user_id, org_id) values (v_user, v_org);

  return query select true, 0, greatest(0, p_daily_limit - v_count_today - 1);
end;
$$;

grant execute on function public.check_and_record_ai_request(int, int) to authenticated;
