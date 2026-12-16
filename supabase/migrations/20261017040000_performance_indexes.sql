-- Indexes for the columns the app filters and sorts by on every page, and
-- the ones row-level security checks on every row (created_by = auth.uid(),
-- group membership). Small tables don't notice; an agency with a few
-- thousand contacts and tasks does.
--
-- Foreign keys whose parent rows get deleted (a client, a listing, a
-- partner) also need an index on the referencing side, or each delete
-- scans the whole child table to set its references to null.
--
-- Plain (not CONCURRENTLY) so the file runs in the Supabase SQL editor;
-- on tables this size each takes well under a second.
-- Safe to apply in any order and to re-apply.

create index if not exists clients_org_created_idx on public.clients (org_id, created_at desc);
create index if not exists clients_created_by_idx on public.clients (created_by);

create index if not exists listings_org_updated_idx on public.listings (org_id, updated_at desc);
create index if not exists listings_created_by_idx on public.listings (created_by);
create index if not exists listings_sold_to_client_idx on public.listings (sold_to_client_id) where sold_to_client_id is not null;
create index if not exists listings_sold_requirement_idx on public.listings (sold_requirement_id) where sold_requirement_id is not null;

create index if not exists tasks_created_by_idx on public.tasks (created_by);
create index if not exists tasks_org_start_idx on public.tasks (org_id, start_time);

create index if not exists org_memberships_org_idx on public.org_memberships (org_id);
create index if not exists profiles_org_idx on public.profiles (org_id);

create index if not exists group_members_user_idx on public.group_members (user_id);
create index if not exists groups_org_idx on public.groups (org_id);

create index if not exists deals_client_idx on public.deals (client_id) where client_id is not null;
create index if not exists deals_created_by_idx on public.deals (created_by);

create index if not exists buyer_requirements_created_by_idx on public.buyer_requirements (created_by);
create index if not exists buyer_requirements_matched_listing_idx on public.buyer_requirements (matched_listing_id) where matched_listing_id is not null;

create index if not exists partners_org_name_idx on public.partners (org_id, name);
create index if not exists partner_reviews_partner_idx on public.partner_reviews (partner_id);
create index if not exists listing_service_items_partner_idx on public.listing_service_items (partner_id) where partner_id is not null;

create index if not exists request_templates_org_idx on public.request_templates (org_id);
create index if not exists comments_org_created_idx on public.comments (org_id, created_at desc);
create index if not exists task_google_events_user_idx on public.task_google_events (user_id);
