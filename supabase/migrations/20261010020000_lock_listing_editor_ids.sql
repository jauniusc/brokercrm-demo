-- The listings update policy (needed so any editor can update the fields
-- they're allowed to touch) doesn't restrict which columns change, so any
-- editor could already rewrite editor_ids directly via the API even though
-- the app's own updateListingEditors action only lets the creator or the
-- agency owner do that. This closes the gap at the database layer too.

create or replace function public.enforce_listing_editor_ids_change()
returns trigger
language plpgsql
as $$
begin
  if current_user in ('authenticated', 'anon')
     and new.editor_ids is distinct from old.editor_ids
     and old.created_by is distinct from auth.uid()
     and public.current_org_role() <> 'owner' then
    raise exception 'Redagavimo teises keisti gali tik objekto kūrėjas arba agentūros savininkas.'
      using errcode = 'P0001';
  end if;

  return new;
end;
$$;

drop trigger if exists listings_enforce_editor_ids_change on public.listings;

create trigger listings_enforce_editor_ids_change
before update on public.listings
for each row execute function public.enforce_listing_editor_ids_change();
