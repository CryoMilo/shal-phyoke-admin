-- Shared items: one switch for something several dishes use (dough stick, drumsticks).
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

create function pg_temp.as_app(app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000003', 'role', 'authenticated', 'app_metadata', app)::text, true);
$$;
grant execute on all functions in schema pg_temp to authenticated;

select has_table('public', 'shared_items', 'shared items are stored');
select has_table('public', 'menu_item_shared_items', 'dishes link to shared items');
select has_trigger('public', 'shared_items', 'menu_broadcast_shop', 'a switch reaches every open phone');
select has_trigger('public', 'menu_item_shared_items', 'menu_broadcast_shop', 'a dish link reaches every open phone');

insert into public.shared_items (id, name_burmese, name_english) values ('5a000000-0000-0000-0000-000000000001', 'ကြက်ပေါင်', 'Drumsticks');
insert into public.menu_item_shared_items (menu_item_id, shared_item_id)
select id, '5a000000-0000-0000-0000-000000000001' from public.menu_items where archived_at is null order by name_burmese limit 2;

set local role authenticated;
select pg_temp.as_app('{"role": "staff"}');
select is((select count(*)::int from public.menu_item_shared_items where shared_item_id = '5a000000-0000-0000-0000-000000000001'), 2, 'staff read the links');
update public.shared_items set in_stock = false where id = '5a000000-0000-0000-0000-000000000001';
select is((select in_stock from public.shared_items where id = '5a000000-0000-0000-0000-000000000001'), false, 'staff switch a shared item off');

select pg_temp.as_app('{"role": "admin"}');
delete from public.shared_items where id = '5a000000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.menu_item_shared_items where shared_item_id = '5a000000-0000-0000-0000-000000000001'), 0, 'deleting a shared item drops its links');
select is((select count(*)::int from public.menu_items where archived_at is null) > 0, true, 'the dishes stay');

reset role;
set local role anon;
select throws_ok($$ select count(*) from public.shared_items $$, '42501', null, 'anon cannot read shared items');

select * from finish();
rollback;
