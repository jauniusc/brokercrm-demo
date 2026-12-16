-- A task could already point at a client and a listing; brokers also need
-- to attach the specialist it involves (notary, appraiser, photographer…)
-- from the partner directory.
alter table public.tasks
  add column partner_id uuid references public.partners (id) on delete set null;

create index tasks_partner_id_idx on public.tasks (partner_id);
