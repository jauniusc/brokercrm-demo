-- tasks_assignee_present (added in 20260920000000) required at least one of
-- assigned_to/assigned_group_id to stay set. But assigned_group_id has
-- "on delete set null" — deleting a group whose tasks had no individual
-- assignee (the norm, since assignment used to be exclusively one or the
-- other) leaves both null and trips that check, breaking group deletion.
-- Drop it: a task with neither is a legitimate ("unassigned") state, and
-- the UI already renders that fine.
alter table public.tasks drop constraint if exists tasks_assignee_present;
