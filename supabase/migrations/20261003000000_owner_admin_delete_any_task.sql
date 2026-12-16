-- "Creators delete their tasks" only ever let the task's own creator delete
-- it — an owner/admin trying to delete someone else's task silently no-oped
-- (0 rows deleted, no error) even though the UI now offers them the delete
-- button (see task-modal.tsx). Widen the policy to match the "Creators and
-- owners update tasks" policy from 20260929000000.
drop policy if exists "Creators delete their tasks" on public.tasks;

create policy "Creators and owners delete tasks"
on public.tasks for delete
using (
  org_id = public.current_org_id()
  and (
    created_by = auth.uid()
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.org_id = public.current_org_id() and p.role in ('owner', 'admin')
    )
  )
);
