-- Phase 4 data layer: menu changes go out on a private shop:menu broadcast, one per statement.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

create temp table seen as select count(*)::int n from realtime.messages where topic = 'shop:menu';
create function pg_temp.new_menu_messages() returns int language sql as $$
  select (select count(*)::int from realtime.messages where topic = 'shop:menu') - (select n from seen)
$$;
create function pg_temp.mark() returns void language sql as $$
  update seen set n = (select count(*)::int from realtime.messages where topic = 'shop:menu')
$$;

insert into public.menu_items (id, name_burmese, name_english, price, category, is_combo) values
  ('f4000000-0000-0000-0000-000000000001', 'A-mm', 'A', 10, 'Rice', true),
  ('f4000000-0000-0000-0000-000000000002', 'B-mm', 'B', 10, 'Rice', false),
  ('f4000000-0000-0000-0000-000000000003', 'C-mm', 'C', 10, 'Extra', false);
select pg_temp.mark();

update public.menu_items set price = price where id::text like 'f4000000-%';
select is(pg_temp.new_menu_messages(), 1, 'an update touching 3 items sends one message');
select pg_temp.mark();

insert into public.menu_item_extras (menu_item_id, extra_item_id)
  values ('f4000000-0000-0000-0000-000000000002', 'f4000000-0000-0000-0000-000000000003');
with s as (insert into public.combo_steps (combo_id, label, position) values ('f4000000-0000-0000-0000-000000000001', 'step 1', 1) returning id)
insert into public.combo_step_options (step_id, menu_item_id, is_default, position) select id, 'f4000000-0000-0000-0000-000000000002', true, 1 from s;
insert into public.quick_notes (label, type) values ('No ice', 'radio');
select is(pg_temp.new_menu_messages(), 4, 'extras, combo steps, step options and quick notes each send one message per statement');

select is((select bool_and(private) from realtime.messages where topic = 'shop:menu'), true, 'the topic is private');
select policy_cmd_is('realtime', 'messages', 'shop menu: receive', 'select', 'receive policy is select');

-- Who can receive: a POS device yes, a signed-in account with no shop role no.
select set_config('realtime.topic', 'shop:menu', true);
set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b6000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{}}', true);
select is((select count(*)::int from realtime.messages where topic = 'shop:menu'), 0, 'no shop role: sees nothing');
select set_config('request.jwt.claims', '{"sub":"b6000000-0000-0000-0000-000000000002","role":"authenticated","app_metadata":{"role":"device","allowed_modules":["pos"]}}', true);
select ok((select count(*)::int from realtime.messages where topic = 'shop:menu') > 0, 'pos device: receives');
reset role;

select * from finish();
rollback;
