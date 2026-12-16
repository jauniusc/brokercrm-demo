-- Turns the plain calendar task into a lightweight task-manager record:
-- status/priority for list & kanban views, free-form tags for filtering,
-- and an optional link to the client or listing it's about.
alter table tasks
  add column if not exists status text not null default 'todo',
  add column if not exists priority text not null default 'medium',
  add column if not exists tags text[],
  add column if not exists client_id uuid references clients (id) on delete set null,
  add column if not exists listing_id uuid references listings (id) on delete set null;

alter table tasks
  add constraint tasks_status_check check (status in ('todo', 'in_progress', 'done'));

alter table tasks
  add constraint tasks_priority_check check (priority in ('low', 'medium', 'high'));

create index if not exists tasks_client_id_idx on tasks (client_id);
create index if not exists tasks_listing_id_idx on tasks (listing_id);
