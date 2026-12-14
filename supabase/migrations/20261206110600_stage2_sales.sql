-- Phase 3 stage 2: what was sold, read from the lines of completed orders (design 5.6).
-- monthly_sales is dropped in stage 3; the dashboard and reports read these instead.

create view public.sales_lines with (security_invoker = true) as
select l.order_id,
       (o.created_at at time zone 'Asia/Bangkok')::date as day,
       l.menu_item_id,
       l.kind,
       l.quantity * coalesce(p.quantity, 1) as quantity_sold,
       l.line_total as gross,
       l.line_total - l.discount_share as net,
       o.order_type,
       o.payment_method
from public.order_lines l
join public.orders o on o.id = l.order_id
left join public.order_lines p on p.id = l.parent_line_id
where o.pos_order_status = 'completed';

create function public.sales_by_item(p_from date, p_to date)
returns table (menu_item_id uuid, name_burmese text, name_english text, category public.menu_category,
               kind text, quantity_sold bigint, gross numeric, net numeric)
language sql stable security invoker set search_path = '' as $$
  select s.menu_item_id, m.name_burmese, m.name_english, m.category, s.kind,
         sum(s.quantity_sold)::bigint, sum(s.gross), sum(s.net)
  from public.sales_lines s
  join public.menu_items m on m.id = s.menu_item_id
  where s.day between p_from and p_to
  group by s.menu_item_id, m.name_burmese, m.name_english, m.category, s.kind
$$;

revoke all on public.sales_lines from anon;
revoke execute on function public.sales_by_item(date, date) from public, anon;
grant select on public.sales_lines to authenticated;
grant execute on function public.sales_by_item(date, date) to authenticated;
