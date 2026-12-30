-- Phase 3 stage 2: a private shop:orders broadcast replaces postgres_changes on orders (design 5.8).
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

select has_trigger('public', 'orders', 'orders_broadcast_shop', 'broadcast trigger exists');

insert into public.orders (id, order_number) values ('a7000000-0000-0000-0000-000000000001', 'x');
select results_eq(
  $$select array_agg(k order by k) from realtime.messages m, jsonb_object_keys(m.payload) k
    where m.topic = 'shop:orders' and m.payload ->> 'id' = 'a7000000-0000-0000-0000-000000000001'$$,
  $$values (array['id', 'op', 'payment_status', 'status', 'updated_at'])$$,
  'insert broadcasts exactly the 5 keys');
select is((select bool_and(private) from realtime.messages where topic = 'shop:orders'), true, 'the topic is private');
select policies_are('realtime', 'messages', array['shop orders: pos receive', 'shop menu: receive', 'shop requests: pos receive', 'shop buying: staff receive', 'shop device: receive'], 'only the shop receive policies');

select * from finish();
rollback;
