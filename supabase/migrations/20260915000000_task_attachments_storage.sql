-- Storage bucket for free-form file attachments on a task (not the fixed
-- per-category slots listing-documents uses — a task can have any number
-- of files). Path convention: <org_id>/<task_id>/<filename>, scoped by org
-- the same way listing-images and listing-documents already are.
insert into storage.buckets (id, name, public)
values ('task-attachments', 'task-attachments', false)
on conflict (id) do nothing;

create policy "Platform admins manage all task attachments"
on storage.objects for all
using (bucket_id = 'task-attachments' and public.is_platform_admin())
with check (bucket_id = 'task-attachments' and public.is_platform_admin());

create policy "Members manage task attachments in their organization"
on storage.objects for all
using (
  bucket_id = 'task-attachments'
  and (storage.foldername(name))[1] = public.current_org_id()::text
)
with check (
  bucket_id = 'task-attachments'
  and (storage.foldername(name))[1] = public.current_org_id()::text
);
