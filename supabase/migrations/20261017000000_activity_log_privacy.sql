-- The activity log showed every entry of the agency to every member — so a
-- broker could read a colleague's private client's name, the first 200
-- characters of a comment left on that client, and the title of a task they
-- were never allowed to open, even though the rows themselves stay hidden
-- from them by their own policies.
--
-- An entry is now visible when its viewer could see the record it is about:
--   * your own actions, always;
--   * the agency owner sees everything (they see every client, task and
--     deal anyway);
--   * otherwise the record must still exist and be visible to you under its
--     own table's policies — the check runs as the viewer (security
--     invoker), so it is exactly as strict as opening the record itself;
--   * an admin also keeps seeing deleted tasks and deals, which they could
--     see while they existed.
-- Entries about deleted records the viewer can't vouch for are hidden.
--
-- Safe to apply in any order after 20261011000000 and to re-apply.

create or replace function public.can_view_activity_entry(
  p_entity_type text,
  p_entity_id text,
  p_actor_id uuid
)
returns boolean
language plpgsql
stable
security invoker
set search_path = public
as $$
declare
  v_id uuid := public.try_uuid(p_entity_id);
  v_role public.org_role := public.current_org_role();
begin
  if p_actor_id is not null and p_actor_id = auth.uid() then
    return true;
  end if;

  if v_role = 'owner' or public.is_platform_admin() then
    return true;
  end if;

  if v_role = 'admin' and p_entity_type in ('task', 'deal') then
    return true;
  end if;

  if v_id is null then
    return false;
  end if;

  -- One branch per type rather than a single CASE: each query is only
  -- planned when reached, so a table from a migration not yet applied
  -- (contact_groups, listing_document_links) can't break the others.
  if p_entity_type = 'client' then
    return exists (select 1 from public.clients where id = v_id);
  elsif p_entity_type = 'task' then
    return exists (select 1 from public.tasks where id = v_id);
  elsif p_entity_type = 'deal' then
    return exists (select 1 from public.deals where id = v_id);
  elsif p_entity_type = 'requirement' then
    return exists (select 1 from public.buyer_requirements where id = v_id);
  elsif p_entity_type = 'comment' then
    return exists (select 1 from public.comments where id = v_id);
  elsif p_entity_type = 'listing' then
    return exists (select 1 from public.listings where id = v_id);
  elsif p_entity_type = 'listing_document_link' then
    return exists (select 1 from public.listing_document_links where id = v_id);
  elsif p_entity_type = 'partner' then
    return exists (select 1 from public.partners where id = v_id);
  elsif p_entity_type = 'partner_review' then
    return exists (select 1 from public.partner_reviews where id = v_id);
  elsif p_entity_type = 'group' then
    return exists (select 1 from public.groups where id = v_id);
  elsif p_entity_type = 'contact_group' then
    return exists (select 1 from public.contact_groups where id = v_id);
  elsif p_entity_type = 'municipality_contact' then
    return exists (select 1 from public.municipality_contacts where id = v_id);
  elsif p_entity_type = 'request_template' then
    return exists (select 1 from public.request_templates where id = v_id);
  elsif p_entity_type = 'profile' then
    return exists (select 1 from public.profiles where id = v_id);
  end if;

  return false;
end;
$$;

grant execute on function public.can_view_activity_entry(text, text, uuid) to authenticated;

drop policy if exists "Members view activity in their organization" on public.activity_log;
create policy "Members view activity in their organization"
on public.activity_log for select
using (
  org_id = public.current_org_id()
  and public.can_view_activity_entry(entity_type, entity_id, actor_id)
);
