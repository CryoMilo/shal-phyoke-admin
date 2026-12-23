-- Other place with a location pin (Damian, 2026-12-23): the plus code staff paste into Bolt.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

create function pg_temp.as_app(app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000009', 'role', 'authenticated', 'email', 'pos@shop.test', 'app_metadata', app)::text, true);
$$;
grant execute on function pg_temp.as_app(jsonb) to authenticated;

insert into public.bot_orders (id, psid, source, status, messenger_name, fulfilment, address, plus_code, items, stage_at) values
  ('db000000-0000-0000-0000-0000000000c1', 'psid-pin-1', 'page', 'approval_wait', 'Pin Test', 'delivery', 'The Room, Tower B', 'QJ8V+C2 Bangkok', '[]', now());

select lives_ok($$ update public.bot_orders set plus_code = '7P52QJ8V+C2' where id = 'db000000-0000-0000-0000-0000000000c1' $$, 'a full code is kept');
select throws_ok($$ update public.bot_orders set plus_code = 'call me' where id = 'db000000-0000-0000-0000-0000000000c1' $$, '23514', null, 'anything else is refused');
update public.bot_orders set plus_code = 'QJ8V+C2 Bangkok' where id = 'db000000-0000-0000-0000-0000000000c1';

select pg_temp.as_app('{"role":"admin"}');
set local role authenticated;
create temp table r on commit drop as select public.order_requests() as v;
select is((select x ->> 'plus_code' from jsonb_array_elements((select v from r)) x where x ->> 'id' = 'db000000-0000-0000-0000-0000000000c1'), 'QJ8V+C2 Bangkok', 'staff see it on the request');
select is((select x ->> 'address' from jsonb_array_elements((select v from r)) x where x ->> 'id' = 'db000000-0000-0000-0000-0000000000c1'), 'The Room, Tower B', 'the address stays as typed');

select * from finish();
rollback;
