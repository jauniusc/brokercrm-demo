-- "Forgot password" mails were throttled in server memory only. On Vercel
-- every request may land on a different instance, each with an empty
-- memory, so the form could be used to flood someone's inbox.
--
-- One row per reset request (the address is stored hashed, never in
-- clear). Only the service-role client in the forgot-password action
-- touches this table: RLS is on and there are no policies at all.
--
-- Safe to apply in any order and to re-apply.

create table if not exists public.password_reset_requests (
  id bigint generated always as identity primary key,
  email_hash text not null,
  created_at timestamptz not null default now()
);

create index if not exists password_reset_requests_email_created_idx
  on public.password_reset_requests (email_hash, created_at desc);
create index if not exists password_reset_requests_created_idx
  on public.password_reset_requests (created_at desc);

alter table public.password_reset_requests enable row level security;
revoke all on public.password_reset_requests from anon, authenticated;
