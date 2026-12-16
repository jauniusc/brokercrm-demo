-- Denormalized cover image path, so the listings list page can read it
-- straight off the row instead of calling Storage's list() once per
-- listing on every page load.
alter table listings add column if not exists cover_image_path text;
