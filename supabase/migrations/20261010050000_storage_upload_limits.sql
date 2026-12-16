-- None of the upload buckets restricted file type or size — the browser's
-- self-reported Content-Type was trusted as-is, so anything (including an
-- SVG carrying a <script>, served back from the storage origin) could be
-- uploaded as a "photo" or "avatar". Supabase Storage enforces these two
-- columns itself on every upload, independent of whatever contentType the
-- client claims, so this is a real server-side boundary rather than a
-- client-side check that can be skipped by calling the API directly.
--
-- Client-side checks were added too (src/lib/upload-validation.ts) for a
-- fast, friendly error, but this is the actual security boundary.

update storage.buckets set
  file_size_limit = 20971520, -- 20 MB
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp', 'image/gif']
where id = 'listing-images';

update storage.buckets set
  file_size_limit = 20971520, -- 20 MB
  allowed_mime_types = array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'image/jpeg',
    'image/png'
  ]
where id = 'listing-documents';

update storage.buckets set
  file_size_limit = 26214400, -- 25 MB
  allowed_mime_types = array[
    'application/pdf',
    'application/msword',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.ms-excel',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    'text/plain',
    'image/jpeg',
    'image/png',
    'image/webp'
  ]
where id = 'task-attachments';

update storage.buckets set
  file_size_limit = 5242880, -- 5 MB
  allowed_mime_types = array['image/jpeg', 'image/png', 'image/webp']
where id = 'avatars';
