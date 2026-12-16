-- The general "Creators update their tasks" RLS policy only allows the
-- task's creator to UPDATE it — so an assignee who isn't the creator gets
-- a silent no-op (0 rows affected, no error) when dragging a kanban card
-- to a new status, or using the quick-peek panel's inline status/priority/
-- term editors. Rather than loosen the general UPDATE policy (which also
-- guards title/dates/reassignment and has more subtle implications), add a
-- narrowly-scoped security-definer function that only ever touches
-- status/priority/term, and allows the creator, any assignee, a member of
-- the assigned group, or an owner/admin to call it.
create or replace function public.update_task_quick_fields(
  p_task_id uuid,
  p_status text default null,
  p_priority text default null,
  p_term text default null
) returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_org_id uuid;
  v_created_by uuid;
  v_assigned_to uuid[];
  v_assigned_group_id uuid;
  v_allowed boolean;
begin
  select org_id, created_by, assigned_to, assigned_group_id
  into v_org_id, v_created_by, v_assigned_to, v_assigned_group_id
  from public.tasks
  where id = p_task_id;

  if v_org_id is null or v_org_id <> public.current_org_id() then
    raise exception 'Task not found';
  end if;

  v_allowed := (
    v_created_by = auth.uid()
    or auth.uid() = any(v_assigned_to)
    or (
      v_assigned_group_id is not null
      and exists (
        select 1 from public.group_members gm
        where gm.group_id = v_assigned_group_id and gm.user_id = auth.uid()
      )
    )
    or exists (
      select 1 from public.profiles p
      where p.id = auth.uid() and p.org_id = public.current_org_id() and p.role in ('owner', 'admin')
    )
  );

  if not v_allowed then
    raise exception 'Not authorized to update this task';
  end if;

  update public.tasks set
    status = coalesce(p_status, status),
    priority = coalesce(p_priority, priority),
    term = coalesce(p_term, term)
  where id = p_task_id;
end;
$$;

grant execute on function public.update_task_quick_fields(uuid, text, text, text) to authenticated;
