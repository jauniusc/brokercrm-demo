-- One stable, per-organization token used to expose an XML feed of active
-- listings (Aruodas/Domoplius-style import feed) at /api/feed/[token].
-- The feed route reads with the service-role client, so no RLS policy is
-- needed here — the token itself is the access control.
alter table public.organizations
  add column feed_token uuid not null default gen_random_uuid() unique;
