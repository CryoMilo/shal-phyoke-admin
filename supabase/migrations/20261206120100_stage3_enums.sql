-- Phase 3 stage 3: the status and category types keep only the values in use (design 5.11).
-- Postgres can't drop enum values, so each type is re-created and the column moved over.

do $$
begin
  if exists (select 1 from public.orders
             where pos_order_status::text not in ('pending', 'out_for_delivery', 'completed', 'cancelled')) then
    raise exception 'Orders still hold an old status (preparing, ready or refunded); map them first.';
  end if;
  if exists (select 1 from public.menu_items where category::text in ('Discontinued', 'Other', 'Combo')) then
    raise exception 'Menu items still use Discontinued, Other or Combo; re-categorise them first.';
  end if;
end;
$$;

-- These name the old types or watch the column; re-created below.
drop function public.sales_by_item(date, date);
drop view public.sales_lines;
drop trigger trg_orders_after_recalc_customer_update on public.orders;

create type public.order_status as enum ('pending', 'out_for_delivery', 'completed', 'cancelled');
alter table public.orders alter column pos_order_status drop default;
alter table public.orders
  alter column pos_order_status type public.order_status using pos_order_status::text::public.order_status;
alter table public.orders alter column pos_order_status set default 'pending';
drop type public.pos_order_status;

-- As in 20261206104923_stage1_order_triggers.sql.
create trigger trg_orders_after_recalc_customer_update
  after update of customer_id, pos_order_status, notes on public.orders
  for each row when (old.customer_id is distinct from new.customer_id
                     or old.pos_order_status is distinct from new.pos_order_status
                     or old.notes is distinct from new.notes)
  execute function public.trg_recalc_customer_after_order();

alter type public.menu_category rename to menu_category_old;
create type public.menu_category as enum ('Salad', 'Rice', 'Noodles', 'Drink', 'Extra', 'Snack');
alter table public.menu_items
  alter column category type public.menu_category using category::text::public.menu_category;
drop type public.menu_category_old;

drop type public.serve_type;

-- As in 20261206110600_stage2_sales.sql.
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
