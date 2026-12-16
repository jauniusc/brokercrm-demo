-- public.projects was created as multi-tenant scaffolding on day one and
-- never adopted by the app (no code references it) — its only policy was
-- an unrestricted "for all using (true)". Dropping rather than leaving a
-- no-auth-check table sitting in the schema.

drop table if exists public.projects;
