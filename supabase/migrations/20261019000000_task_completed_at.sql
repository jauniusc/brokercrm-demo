-- When a task was marked done. The task list moves a task into the archive
-- two days after this, so "Visos" keeps showing only what is still in play.
--
-- Set by a trigger rather than by each server action, so every path that
-- changes the status — the quick-field RPC, the full edit form, the SQL
-- editor — stamps it the same way. Reopening a task clears it.

alter table public.tasks
  add column if not exists completed_at timestamptz;

-- Tasks finished before this column existed: updated_at is the closest
-- record of when that happened.
update public.tasks
set completed_at = updated_at
where status = 'done' and completed_at is null;

create or replace function public.set_task_completed_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if new.status <> 'done' then
    new.completed_at := null;
  elsif tg_op = 'UPDATE' and old.status = 'done' then
    -- Still done: keep the original moment, whatever the update sent.
    new.completed_at := coalesce(old.completed_at, now());
  else
    new.completed_at := now();
  end if;
  return new;
end;
$$;

drop trigger if exists tasks_set_completed_at on public.tasks;
create trigger tasks_set_completed_at
before insert or update of status, completed_at on public.tasks
for each row execute function public.set_task_completed_at();
