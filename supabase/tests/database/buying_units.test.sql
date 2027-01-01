-- Units an admin sets in Settings: who may read and change them, and what Telegram says.
begin;
create extension if not exists pgtap with schema extensions;
select plan(18);
insert into auth.users (id, email) select ('bf000000-0000-0000-0000-00000000000' || n)::uuid, 'u' || n || '@local.test' from unnest(array[1,9]) n;
insert into public.employees (id, name, phone, salary, is_active) values ('bf100000-0000-0000-0000-000000000001', 'Zz 1', '1', 1, true);
insert into public.shop_accounts (id, username, kind, employee_id) values ('bf000000-0000-0000-0000-000000000001', 'un1', 'staff', 'bf100000-0000-0000-0000-000000000001');
create function pg_temp.who(n int, role text default 'staff') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bf000000-0000-0000-0000-00000000000' || n, 'role', 'authenticated', 'app_metadata', jsonb_build_object('role', role))::text, true) $$;
grant execute on all functions in schema pg_temp to authenticated, anon;

select is((select count(*)::int from public.buy_items where removed_at is null and (unit not in (select id from public.buy_units where removed_at is null) or buy_unit not in (select id from public.buy_units where removed_at is null))), 0, 'every unit an item uses is on the list');
select is((select string_agg(my || '=' || en, ',' order by position) from public.buy_units where id in ('pack', 'bottle', 'kg', 'piece', 'dozen')), 'ထုပ်=Bag,ဘူး=Bottle,ကီလို=Kg,လုံး=Piece,ဒါဇင်=Dozen', 'the shop''s own words');
select is((select string_agg(id, ',' order by position) from public.buy_units where collection and id in ('dozen', 'tray', 'pack')), 'dozen,tray', 'a dozen and a tray are collections');

set local role authenticated;
select pg_temp.who(9, 'admin');
select lives_ok($$insert into public.buy_units (id, my, en, th, collection) values ('zzjar', 'အိုး', 'Jar', '', false)$$, 'an admin adds one, Thai is optional');
select throws_ok($$insert into public.buy_units (id, my, en) values ('zzbad', ' ', 'Jar')$$, '23514', null, 'the Burmese name is needed');
select lives_ok($$update public.buy_units set my = 'အိုးကြီး' where id = 'zzjar'$$, 'renames it');
select lives_ok($$insert into public.buy_items (name_my, name_en, name_th, unit, buy_unit, pack_size, kind) values ('zz', 'zzhoney', 'zz', 'zzjar', 'dozen', 12, 'num')$$, 'an item uses it');
select throws_ok($$update public.buy_units set removed_at = now() where id = 'zzjar'$$, 'P0001', 'Items still use it', 'then it stays');
select throws_ok($$update public.buy_units set removed_at = now() where id = 'dozen'$$, 'P0001', 'Items still use it', 'so does what it is bought by');
select lives_ok($$update public.buy_items set removed_at = now() where name_en = 'zzhoney'$$, 'the item is deleted');
select lives_ok($$update public.buy_units set removed_at = now() where id = 'zzjar'$$, 'and now the unit can be too');
select is((select my from public.buy_units where id = 'zzjar'), 'အိုးကြီး', 'old orders still know its name');
select throws_ok($$delete from public.buy_units where id = 'zzjar'$$, '42501', null, 'nothing is erased');

select pg_temp.who(1);
select ok((select count(*) from public.buy_units) > 5, 'staff read the names, to count');
select throws_ok($$insert into public.buy_units (id, my, en) values ('zzs', 'a', 'a')$$, '42501', null, 'staff add none');
update public.buy_units set my = 'x' where id = 'kg';
select is((select my from public.buy_units where id = 'kg'), 'ကီလို', 'and change none');
reset role;
set local role anon;
select throws_ok($$select * from public.buy_units$$, '42501', null, 'visitors read nothing');
reset role;
select is(public.buy_unit_my('kg') || ',' || public.buy_unit_my('something old'), 'ကီလို,something old', 'Telegram gets the Burmese word');
select * from finish();
rollback;
