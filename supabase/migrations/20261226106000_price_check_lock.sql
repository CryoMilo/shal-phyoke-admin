-- A price check (quote_lines) writes a trial order and rolls it back. Its order number took the day's order_counters row, one lock
-- for the whole shop, so customers' pages, the request list and staff saves queued behind each other (lunch, 2026-12-25).
-- Price checks now bring their own number, unique per check, and leave the counter alone.

CREATE OR REPLACE FUNCTION public.set_order_number()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if new.order_number = 'quote-' || new.id then
    return new; -- a price check (quote_lines), rolled back at once
  end if;
  new.order_number := public.next_order_number((coalesce(new.created_at, now()) at time zone 'Asia/Bangkok')::date);
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.quote_lines(p jsonb)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  v_id uuid := gen_random_uuid();
  v_out jsonb;
  v_sub numeric(10,2);
  v_fee numeric(10,2) := coalesce((p ->> 'delivery_fee')::numeric, 0);
  v_disc numeric(10,2);
begin
  begin
    insert into public.orders (id, order_number, client_request_id, order_type, payment_status, created_by_name)
    values (v_id, 'quote-' || v_id, v_id, 'takeaway', 'unpaid', 'quote');
    perform public.write_order_lines(v_id, jsonb_build_object('lines', p -> 'lines', 'delivery_fee', 0));
    select subtotal into v_sub from public.orders where id = v_id;
    select coalesce(jsonb_agg(jsonb_build_object(
             'index', l.position - 1, 'menu_item_id', l.menu_item_id, 'name_burmese', l.name_burmese, 'name_english', l.name_english,
             'quantity', l.quantity, 'unit_price', l.unit_price, 'note', l.note,
             'line_total', l.line_total + coalesce((select sum(c.line_total) from public.order_lines c where c.parent_line_id = l.id), 0),
             'extras', coalesce((select jsonb_agg(jsonb_build_object('name_burmese', c.name_burmese, 'name_english', c.name_english,
                                   'quantity', c.quantity, 'price', c.unit_price, 'kind', c.kind) order by c.position)
                                 from public.order_lines c where c.parent_line_id = l.id), '[]'::jsonb))
           order by l.position), '[]'::jsonb)
    into v_out
    from public.order_lines l where l.order_id = v_id and l.parent_line_id is null;
    raise exception using errcode = 'QT001';
  exception when sqlstate 'QT001' then
    null; -- rolled back; the numbers stay in the variables
  end;
  v_disc := least(coalesce((p ->> 'discount_amount')::numeric, 0), v_sub);
  return jsonb_build_object('lines', v_out, 'subtotal', v_sub, 'discount', v_disc, 'delivery_fee', v_fee, 'total', v_sub - v_disc + v_fee);
end;
$function$;
