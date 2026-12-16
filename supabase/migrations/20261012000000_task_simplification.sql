-- Tasks lose the parts the agency never used and gain the two it asked for.
--
-- Gone: subtasks, repeats, free-form tags, and the "Vykdoma" middle state —
-- a task is either done or it isn't. Existing subtasks become ordinary
-- tasks and materialized repeat occurrences stay as the separate tasks they
-- always were, so nothing disappears from anybody's list.
--
-- New: where the task happens, and how long before it starts to remind.

alter table public.tasks
  add column if not exists location text,
  add column if not exists reminder_minutes integer
    check (reminder_minutes is null or (reminder_minutes >= 0 and reminder_minutes <= 20160));

-- Two states only. Anything still marked as in progress is simply not done.
update public.tasks set status = 'todo' where status = 'in_progress';

alter table public.tasks drop constraint if exists tasks_status_check;
alter table public.tasks
  add constraint tasks_status_check check (status in ('todo', 'done'));

drop index if exists public.tasks_parent_task_id_idx;
drop index if exists public.tasks_recurrence_id_idx;

alter table public.tasks
  drop column if exists tags,
  drop column if exists parent_task_id,
  drop column if exists recurrence_id,
  drop column if exists recurrence_freq;
