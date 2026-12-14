-- Kitchen ticket: send extras and the line's typed note apart, so the ticket can print "+ extras" and
-- "» note" on their own lines. `note` and `own_note` stay as they were for bridges not yet updated.
create or replace function public.kitchen_ticket_items(p_order_id uuid) returns jsonb
language sql stable set search_path = '' as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'name', coalesce(nullif(l.name_burmese, ''), l.name_english, 'Unknown Item'),
           'qty', l.quantity,
           'price', l.unit_price + coalesce(x.extra_per_unit, 0) + coalesce(m.charge_per_unit, 0),
           'extra_price', coalesce(x.extra_per_unit, 0) + coalesce(m.charge_per_unit, 0),
           'final_price', l.unit_price + coalesce(x.extra_per_unit, 0) + coalesce(m.charge_per_unit, 0),
           'note', nullif(concat_ws(', ', x.extra_names, m.member_names, l.note), ''),
           'own_note', nullif(concat_ws(', ', x.extra_names, l.note), ''),
           'extras', x.extra_names,
           'item_note', nullif(l.note, ''),
           'children', coalesce(m.children, '[]'::jsonb))
         order by l.position), '[]'::jsonb)
  from public.order_lines l
  left join lateral (
    select sum(c.unit_price * c.quantity) as extra_per_unit,
           string_agg(coalesce(nullif(c.name_burmese, ''), c.name_english), ', ' order by c.position) as extra_names
    from public.order_lines c where c.parent_line_id = l.id and c.kind = 'extra'
  ) x on true
  left join lateral (
    select sum(c.unit_price) as charge_per_unit,
           string_agg(coalesce(nullif(c.name_burmese, ''), c.name_english)
                        || case when c.quantity > 1 then ' x' || c.quantity else '' end
                        || case when c.note is not null then ' (' || c.note || ')' else '' end,
                      ' + ' order by c.position) as member_names,
           jsonb_agg(jsonb_build_object('name', coalesce(nullif(c.name_burmese, ''), c.name_english),
                                        'qty', c.quantity, 'note', c.note) order by c.position) as children
    from public.order_lines c where c.parent_line_id = l.id and c.kind = 'combo_member'
  ) m on true
  where l.order_id = p_order_id and l.kind = 'item'
$$;

-- Cash slip: a slip printed after an admin fixed the count says so, so staff can tell it from the first one.
create or replace function public.queue_cash_slip(p_record_id uuid, p_label text default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.cash_slips (cash_record_id, label, drawer_cash, change_bag, counted_by_name, counted_at)
  select r.id,
         coalesce(p_label,
                  (select s.label from public.cash_slips s where s.cash_record_id = r.id order by s.created_at limit 1),
                  case when exists (select 1 from public.cash_records e where e.day = r.day and e.kind = 'close' and e.created_at < r.created_at)
                       then 'Evening close' else 'Morning close' end)
           || case when r.fixed_at is not null then ' (fixed)' else '' end,
         r.income, r.change_bag, r.created_by_name, r.created_at
  from public.cash_records r where r.id = p_record_id and r.kind = 'close';
$$;
revoke execute on function public.queue_cash_slip(uuid, text) from public, anon, authenticated;
