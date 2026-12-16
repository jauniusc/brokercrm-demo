-- Quick task-type presets (Susitikimas/Skambutis/Apžiūra/Notaras), and
-- simple recurrence: a repeating task is materialized as several ordinary
-- task rows sharing a recurrence_id, so existing single-task edit/delete,
-- RLS, and visibility logic all keep working unchanged.
alter table public.tasks
  add column task_type text check (task_type is null or task_type in ('meeting', 'call', 'viewing', 'notary')),
  add column recurrence_id uuid,
  add column recurrence_freq text check (recurrence_freq is null or recurrence_freq in ('weekly', 'monthly', 'yearly'));

create index tasks_recurrence_id_idx on public.tasks (recurrence_id) where recurrence_id is not null;

-- A task could only ever have a person OR a group assigned — loosen that
-- to "at least one of the two", so a task can have both a person and a
-- group attached at once.
alter table public.tasks drop constraint if exists tasks_assignee_xor;
alter table public.tasks add constraint tasks_assignee_present check (
  (assigned_to is not null and coalesce(array_length(assigned_to, 1), 0) > 0)
  or assigned_group_id is not null
);
