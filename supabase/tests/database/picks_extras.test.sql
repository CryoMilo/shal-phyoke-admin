-- Your Picks, the cart's fixed extras, and stamps when orders are combined (Damian, 2026-12-24).
begin;
create extension if not exists pgtap with schema extensions;
select plan(11);

create function pg_temp.as_app(app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000003', 'role', 'authenticated', 'email', 'boss@example.test', 'app_metadata', app)::text, true);
$$;
grant execute on function pg_temp.as_app(jsonb) to authenticated;

insert into public.customers (id, name, messenger_psid) values
  ('ca000000-0000-0000-0000-000000000001', 'Ma Picks', 'p-picks'), ('ca000000-0000-0000-0000-000000000002', 'Ma New', 'p-new');
insert into public.menu_items (id, name_burmese, name_english, price, category, tags) values
  ('fa000000-0000-0000-0000-000000000001', 'က', 'Often', 150, 'Rice', '{day}'),
  ('fa000000-0000-0000-0000-000000000002', 'ခ', 'Twice', 150, 'Rice', '{day}'),
  ('fa000000-0000-0000-0000-000000000003', 'ဂ', 'Once', 150, 'Rice', '{day}'),
  ('fa000000-0000-0000-0000-000000000004', 'ဃ', 'Egg', 10, 'Extra', '{day}');
insert into public.order_page_links (token, psid, expires_at) values
  ('tokpick0000000000000000000000001', 'p-picks', now() + interval '1 hour'),
  ('tokpick0000000000000000000000002', 'p-new', now() + interval '1 hour'),
  ('tokpick0000000000000000000000003', 'p-nobody', now() + interval '1 hour');
insert into public.app_settings (key, value) values ('order_page', '{"cart_extras": ["fa000000-0000-0000-0000-000000000004"], "stamp_per": 100, "coupon_stamps": 10, "coupon_value": 69}')
on conflict (key) do update set value = public.app_settings.value || excluded.value;

create function pg_temp.past(n int, p_status text, p_dishes int[]) returns void language plpgsql as $$
begin
  insert into public.orders (id, order_number, order_type, customer_id, payment_status, pos_order_status, subtotal, total_amount)
  values (('ea000000-0000-0000-0000-00000000000' || n)::uuid, 'x', 'takeaway', 'ca000000-0000-0000-0000-000000000001', 'unpaid', p_status::order_status, 0, 0);
  insert into public.order_lines (order_id, menu_item_id, kind, position, quantity, unit_price, line_total, name_burmese)
  select ('ea000000-0000-0000-0000-00000000000' || n)::uuid, ('fa000000-0000-0000-0000-00000000000' || x)::uuid, 'item', i, 1, 0, 0, 'x'
  from unnest(p_dishes) with ordinality u(x, i);
end $$;
select pg_temp.past(1, 'pending', '{1,2,4}');
select pg_temp.past(2, 'pending', '{1,2,4}');
select pg_temp.past(3, 'pending', '{1,3}');
select pg_temp.past(4, 'cancelled', '{3}');

set local role anon;
select is(public.order_page_menu('tokpick0000000000000000000000001') -> 'picks',
  '["fa000000-0000-0000-0000-000000000001", "fa000000-0000-0000-0000-000000000002"]'::jsonb,
  'dishes in 2 or more orders, most ordered first; no extras, no cancelled orders');
select is(public.order_page_menu('tokpick0000000000000000000000002') -> 'picks', '[]'::jsonb, 'a new customer has none');
select is(public.order_page_menu('tokpick0000000000000000000000003') -> 'picks', '[]'::jsonb, 'an unlinked chat has none');
select is(public.order_page_menu('tokpick0000000000000000000000003') -> 'cart_extras', '["fa000000-0000-0000-0000-000000000004"]'::jsonb, 'the fixed extras reach the page');
reset role;

-- Three app orders of ฿150 by a customer with a coupon's worth of settings; the first uses the stamp coupon.
insert into public.orders (id, order_number, order_type, customer_id, payment_status, pos_order_status, subtotal, total_amount)
select ('eb000000-0000-0000-0000-00000000000' || n)::uuid, 'x', 'takeaway', 'ca000000-0000-0000-0000-000000000002', 'unpaid', 'pending', 150, 150 from generate_series(1, 3) n;
insert into public.bot_orders (id, psid, source, status, items, order_id, coupon)
select ('db000000-0000-0000-0000-00000000000' || n)::uuid, 'p-new', 'page', 'placed', '[]', ('eb000000-0000-0000-0000-00000000000' || n)::uuid, n = 1 from generate_series(1, 3) n;
select is((public.stamp_status('p-new') ->> 'stamps') || '/' || (public.stamp_status('p-new') ->> 'used'), '3/1', 'before: 3 stamps, 1 coupon used');

select pg_temp.as_app('{"role":"admin"}');
set local role authenticated;
select lives_ok($$ select public.combine_orders('eb000000-0000-0000-0000-000000000001', 'eb000000-0000-0000-0000-000000000002') $$, 'combine 1 into 2');
reset role;
select is((public.stamp_status('p-new') ->> 'stamps') || '/' || (public.stamp_status('p-new') ->> 'used'), '3/1', 'combined: the coupon stays used and ฿50 + ฿50 is not a stamp');
set local role authenticated;
select lives_ok($$ select public.combine_orders('eb000000-0000-0000-0000-000000000002', 'eb000000-0000-0000-0000-000000000003') $$, 'then 2 into 3');
reset role;
select is((public.stamp_status('p-new') ->> 'stamps') || '/' || (public.stamp_status('p-new') ->> 'used'), '3/1', 'combined twice: still the same');
set local role authenticated;
select lives_ok($$ select public.uncombine_order('eb000000-0000-0000-0000-000000000002') $$, 'undo the second');
reset role;
update public.orders set pos_order_status = 'cancelled' where id = 'eb000000-0000-0000-0000-000000000002';
select is((public.stamp_status('p-new') ->> 'stamps') || '/' || (public.stamp_status('p-new') ->> 'used'), '1/0', 'cancelling the order that holds both gives the coupon back');

select * from finish();
rollback;
