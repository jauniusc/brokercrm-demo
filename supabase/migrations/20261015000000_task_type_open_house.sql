-- "Atvirų durų diena" joins the quick task types, so the check has to let
-- it through. Safe to re-apply.
alter table public.tasks drop constraint if exists tasks_task_type_check;
alter table public.tasks
  add constraint tasks_task_type_check
  check (
    task_type is null
    or task_type in ('meeting', 'call', 'viewing', 'notary', 'open_house')
  );
