-- A contact had two comment sections: its own comment (clients.comment —
-- the one shown in the contacts list, the edit form and the hover card)
-- and a separate thread of comments under it. Only the first stays.
--
-- Every note from the thread is appended to the contact's comment as
-- "YYYY-MM-DD · author: text", oldest first, so nothing written there is
-- lost. The thread rows themselves are left in place, untouched.
--
-- Safe to re-apply: a note whose text the comment already contains is
-- skipped, so running this twice doesn't duplicate anything.

do $merge_client_threads$
declare
  r record;
  v_line text;
begin
  for r in
    select
      c.entity_id,
      c.body,
      c.created_at,
      coalesce(nullif(trim(p.full_name), ''), p.email, 'Kolega') as author
    from public.comments c
    left join public.profiles p on p.id = c.created_by
    where c.entity_type = 'client'
    order by c.created_at, c.id
  loop
    v_line := to_char(r.created_at at time zone 'Europe/Vilnius', 'YYYY-MM-DD')
      || ' · ' || r.author || ': ' || r.body;

    update public.clients cl
    set comment = case
      when coalesce(trim(cl.comment), '') = '' then v_line
      else cl.comment || E'\n\n' || v_line
    end
    where cl.id = public.try_uuid(r.entity_id)
      and position(r.body in coalesce(cl.comment, '')) = 0;
  end loop;
end
$merge_client_threads$;
