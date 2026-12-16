-- Tracks the Google Calendar event a task was pushed to, so a later
-- update/delete on the task can update/remove the same Google event
-- instead of creating a duplicate.
alter table public.tasks add column google_event_id text;
