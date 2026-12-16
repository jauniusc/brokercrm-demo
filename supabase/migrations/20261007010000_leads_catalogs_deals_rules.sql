-- Remaining rules agreed on 2026-09-10:
--
--   * Leads: only owner/admin edit or reassign a lead; an agent may only
--     change the status of a lead assigned to them (via RPC).
--   * Partners, partner reviews, request templates, municipality contacts:
--     anyone in the agency adds; only the author or the owner edits/deletes
--     (a review's rating is only ever changed by its author).
--   * Listing service checklist: the listing's creator and editors.
--   * Price history: written by a trigger when the price changes, never by
--     clients directly (anyone could previously insert fake history).
--   * Deals: agents see only their own deals and commissions; owner and
--     admin see all. Deals are either a sale or a rent, and closing one sets
--     the listing to "sold" or "rented".
--   * The portal feed token is only readable by owner/admin.

-- ---------------------------------------------------------------------------
-- Leads.
-- ---------------------------------------------------------------------------

drop policy if exists "Members create leads in their organization" on public.leads;
drop policy if exists "Members update leads in their organization" on public.leads;
drop policy if exists "Creators and owners delete leads" on public.leads;

create policy "Members create leads in their organization"
on public.leads for insert
with check (
  org_id = public.current_org_id()
  and created_by = auth.uid()
  and (assigned_to is null or public.is_current_org_member(assigned_to))
  and (
    public.current_org_role() in ('owner', 'admin')
    or assigned_to is null
    or assigned_to = auth.uid()
  )
);

create policy "Owners and admins update leads"
on public.leads for update
using (
  org_id = public.current_org_id()
  and public.current_org_role() in ('owner', 'admin')
)
with check (
  org_id = public.current_org_id()
  and public.current_org_role() in ('owner', 'admin')
  and (assigned_to is null or public.is_current_org_member(assigned_to))
);

create policy "Owners, admins and unreassigned creators delete leads"
on public.leads for delete
using (
  org_id = public.current_org_id()
  and (
    public.current_org_role() in ('owner', 'admin')
    or (created_by = auth.uid() and (assigned_to is null or assigned_to = auth.uid()))
  )
);

create or replace function public.update_lead_status(p_lead_id uuid, p_status text)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lead public.leads%rowtype;
begin
  select * into v_lead from public.leads where id = p_lead_id;

  if not found or v_lead.org_id <> public.current_org_id() then
    raise exception 'Užklausa nerasta.';
  end if;

  if not (
    public.current_org_role() in ('owner', 'admin')
    or v_lead.assigned_to = auth.uid()
  ) then
    raise exception 'Keisti galima tik tau priskirtos užklausos būseną.';
  end if;

  if p_status = 'converted' then
    raise exception 'Užklausa tampa klientu tik per „Į klientą“.';
  end if;

  update public.leads set status = p_status where id = p_lead_id;
end;
$$;

grant execute on function public.update_lead_status(uuid, text) to authenticated;

create or replace function public.mark_lead_converted(p_lead_id uuid, p_client_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_lead public.leads%rowtype;
begin
  select * into v_lead from public.leads where id = p_lead_id for update;

  if not found or v_lead.org_id <> public.current_org_id() then
    raise exception 'Užklausa nerasta.';
  end if;

  if not (
    public.current_org_role() in ('owner', 'admin')
    or v_lead.assigned_to = auth.uid()
  ) then
    raise exception 'Klientu paversti galima tik tau priskirtą užklausą.';
  end if;

  if v_lead.status = 'converted' then
    raise exception 'Ši užklausa jau paversta klientu.';
  end if;

  if not public.client_in_current_org(p_client_id) then
    raise exception 'Klientas nerastas.';
  end if;

  update public.leads
  set status = 'converted', converted_client_id = p_client_id
  where id = p_lead_id;
end;
$$;

grant execute on function public.mark_lead_converted(uuid, uuid) to authenticated;

-- ---------------------------------------------------------------------------
-- Shared catalogs.
-- ---------------------------------------------------------------------------

drop policy if exists "Members manage partners in their organization" on public.partners;
drop policy if exists "Members manage partner reviews in their organization" on public.partner_reviews;
drop policy if exists "Members manage request templates in their organization" on public.request_templates;
drop policy if exists "Members manage municipality contacts in their organization" on public.municipality_contacts;
drop policy if exists "Members manage listing service items in their organization" on public.listing_service_items;
drop policy if exists "Members manage listing price history in their organization" on public.listing_price_history;

-- partners
create policy "Members view partners in their organization"
on public.partners for select using (org_id = public.current_org_id());

create policy "Members add partners"
on public.partners for insert
with check (org_id = public.current_org_id() and created_by = auth.uid());

create policy "Authors and owners update partners"
on public.partners for update
using (org_id = public.current_org_id() and (created_by = auth.uid() or public.current_org_role() = 'owner'))
with check (org_id = public.current_org_id() and (created_by = auth.uid() or public.current_org_role() = 'owner'));

create policy "Authors and owners delete partners"
on public.partners for delete
using (org_id = public.current_org_id() and (created_by = auth.uid() or public.current_org_role() = 'owner'));

-- partner reviews
create policy "Members view partner reviews in their organization"
on public.partner_reviews for select using (org_id = public.current_org_id());

create policy "Members review partners in their organization"
on public.partner_reviews for insert
with check (
  org_id = public.current_org_id()
  and created_by = auth.uid()
  and exists (
    select 1 from public.partners p
    where p.id = partner_id and p.org_id = public.current_org_id()
  )
);

create policy "Authors update their reviews"
on public.partner_reviews for update
using (org_id = public.current_org_id() and created_by = auth.uid())
with check (org_id = public.current_org_id() and created_by = auth.uid());

create policy "Authors and owners delete reviews"
on public.partner_reviews for delete
using (org_id = public.current_org_id() and (created_by = auth.uid() or public.current_org_role() = 'owner'));

-- request templates
create policy "Members view request templates in their organization"
on public.request_templates for select using (org_id = public.current_org_id());

create policy "Members add request templates"
on public.request_templates for insert
with check (org_id = public.current_org_id() and created_by = auth.uid());

create policy "Authors and owners update request templates"
on public.request_templates for update
using (org_id = public.current_org_id() and (created_by = auth.uid() or public.current_org_role() = 'owner'))
with check (org_id = public.current_org_id() and (created_by = auth.uid() or public.current_org_role() = 'owner'));

create policy "Authors and owners delete request templates"
on public.request_templates for delete
using (org_id = public.current_org_id() and (created_by = auth.uid() or public.current_org_role() = 'owner'));

-- municipality contacts
create policy "Members view municipality contacts in their organization"
on public.municipality_contacts for select using (org_id = public.current_org_id());

create policy "Members add municipality contacts"
on public.municipality_contacts for insert
with check (org_id = public.current_org_id() and created_by = auth.uid());

create policy "Authors and owners update municipality contacts"
on public.municipality_contacts for update
using (org_id = public.current_org_id() and (created_by = auth.uid() or public.current_org_role() = 'owner'))
with check (org_id = public.current_org_id() and (created_by = auth.uid() or public.current_org_role() = 'owner'));

create policy "Authors and owners delete municipality contacts"
on public.municipality_contacts for delete
using (org_id = public.current_org_id() and (created_by = auth.uid() or public.current_org_role() = 'owner'));

-- listing service checklist
create policy "Members view listing service items in their organization"
on public.listing_service_items for select using (org_id = public.current_org_id());

create policy "Listing editors add listing service items"
on public.listing_service_items for insert
with check (org_id = public.current_org_id() and public.can_edit_listing(listing_id));

create policy "Listing editors update listing service items"
on public.listing_service_items for update
using (org_id = public.current_org_id() and public.can_edit_listing(listing_id))
with check (org_id = public.current_org_id() and public.can_edit_listing(listing_id));

create policy "Listing editors delete listing service items"
on public.listing_service_items for delete
using (org_id = public.current_org_id() and public.can_edit_listing(listing_id));

-- price history: read-only for members, written by trigger
create policy "Members view listing price history in their organization"
on public.listing_price_history for select using (org_id = public.current_org_id());

create or replace function public.record_listing_price()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' or new.price is distinct from old.price then
    insert into public.listing_price_history (org_id, listing_id, price)
    values (new.org_id, new.id, new.price);
  end if;

  return new;
end;
$$;

drop trigger if exists listings_record_price on public.listings;

create trigger listings_record_price
after insert or update of price on public.listings
for each row execute function public.record_listing_price();

-- ---------------------------------------------------------------------------
-- Deals.
-- ---------------------------------------------------------------------------

alter table public.deals
  add column if not exists deal_type text not null default 'sale'
  check (deal_type in ('sale', 'rent'));

update public.deals d
set deal_type = 'rent'
from public.listings l
where d.listing_id = l.id and l.deal_type = 'Nuoma';

update public.listings
set status = 'rented'
where status = 'sold' and deal_type = 'Nuoma';

drop policy if exists "Members view deals in their organization" on public.deals;
drop policy if exists "Members create deals in their organization" on public.deals;
drop policy if exists "Members update their own deals" on public.deals;

create policy "Agents view their own deals; owners and admins view all"
on public.deals for select
using (
  org_id = public.current_org_id()
  and (created_by = auth.uid() or public.current_org_role() in ('owner', 'admin'))
);

create policy "Members create deals in their organization"
on public.deals for insert
with check (
  org_id = public.current_org_id()
  and created_by = auth.uid()
  and (listing_id is null or public.listing_in_current_org(listing_id))
  and (client_id is null or public.client_in_current_org(client_id))
);

create policy "Members update their own deals"
on public.deals for update
using (org_id = public.current_org_id() and created_by = auth.uid())
with check (
  org_id = public.current_org_id()
  and created_by = auth.uid()
  and (listing_id is null or public.listing_in_current_org(listing_id))
  and (client_id is null or public.client_in_current_org(client_id))
);

-- Closing a deal marks the listing sold or rented. Allowed for anyone who
-- can edit the listing, or owner/admin recording a deal on an agent's
-- listing (who can't edit the listing itself).
create or replace function public.set_listing_deal_status(p_listing_id uuid, p_status public.listing_status)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if p_status not in ('sold', 'rented') then
    raise exception 'Netinkama būsena.';
  end if;

  if not (
    public.can_edit_listing(p_listing_id)
    or (public.listing_in_current_org(p_listing_id) and public.current_org_role() in ('owner', 'admin'))
  ) then
    raise exception 'Neturi teisės keisti šio objekto būsenos.';
  end if;

  update public.listings set status = p_status where id = p_listing_id;
end;
$$;

grant execute on function public.set_listing_deal_status(uuid, public.listing_status) to authenticated;

-- ---------------------------------------------------------------------------
-- Documents hub: one query instead of a storage listing per listing/task.
-- Security invoker, so storage RLS decides which files come back.
-- ---------------------------------------------------------------------------

create or replace function public.list_visible_documents()
returns table (bucket_id text, name text, updated_at timestamptz)
language sql
stable
security invoker
set search_path = public, storage
as $$
  select o.bucket_id, o.name, o.updated_at
  from storage.objects o
  where o.bucket_id in ('listing-documents', 'task-attachments')
    and (storage.foldername(o.name))[1] = public.current_org_id()::text
  order by o.updated_at desc nulls last
  limit 2000;
$$;

grant execute on function public.list_visible_documents() to authenticated;

-- ---------------------------------------------------------------------------
-- Portal feed token: owner/admin only.
-- ---------------------------------------------------------------------------

revoke select on public.organizations from anon, authenticated;
grant select (id, name, created_by, created_at) on public.organizations to authenticated;

create or replace function public.get_org_feed_token()
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select o.feed_token
  from public.organizations o
  where o.id = public.current_org_id()
    and public.current_org_role() in ('owner', 'admin');
$$;

grant execute on function public.get_org_feed_token() to authenticated;
