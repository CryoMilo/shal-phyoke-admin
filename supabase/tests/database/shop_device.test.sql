-- The shop computer: takes each job once, reads nothing else; admins see it and press its buttons.
begin;
create extension if not exists pgtap with schema extensions;
select plan(36);

update public.print_jobs set status = 'done' where status = 'pending';
update public.shop_sounds set status = 'done' where status = 'pending';
insert into public.menu_items (name_burmese, name_english, price, category) values ('zz', 'zz dish', 1, 'Rice');
insert into storage.objects (bucket_id, name) values ('employee-photos', 'zz.jpg');
insert into public.print_jobs (id, order_no, items, created_at) values
  ('de000000-0000-0000-0000-000000000001', 'zz-old', '[]', now() - interval '21 minutes'),
  ('de000000-0000-0000-0000-000000000002', 'zz-1', '[]', now() - interval '2 minutes'),
  ('de000000-0000-0000-0000-000000000003', 'zz-2', '[]', now() - interval '1 minute');
create function pg_temp.who(role text, modules text default '[]') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', gen_random_uuid(), 'role', 'authenticated', 'app_metadata', jsonb_build_object('role', role, 'allowed_modules', modules::jsonb))::text, true) $$;
create function pg_temp.st(n int) returns text language sql security definer as $$ select status from public.print_jobs where id = ('de000000-0000-0000-0000-00000000000' || n)::uuid $$;
create function pg_temp.sounds(s text) returns bigint language sql security definer as $$ select count(*) from public.shop_sounds where status = s and title like 'zz%' $$;
create function pg_temp.vol() returns int language sql security definer as $$ select volume from public.shop_device $$;
grant execute on all functions in schema pg_temp to authenticated;

set local role authenticated;
select pg_temp.who('device', '["print"]');
select is(public.device_take('print_jobs') ->> 'order_no', 'zz-1', 'the oldest fresh ticket first');
select is(pg_temp.st(1), 'failed', 'a ticket over 20 minutes old is not printed');
select is(public.device_take('print_jobs') ->> 'order_no', 'zz-2', 'then the next one');
select is(public.device_take('print_jobs'), null, 'and none twice');
select lives_ok($$ select public.device_done('print_jobs', 'de000000-0000-0000-0000-000000000002', true) $$, 'printed');
select lives_ok($$ select public.device_done('print_jobs', 'de000000-0000-0000-0000-000000000003', false) $$, 'or not');
select is(pg_temp.st(2) || pg_temp.st(3), 'donefailed', 'both are kept');
select throws_ok($$ select public.device_take('employees') $$, 'P0001', 'Unknown queue', 'only the queues');
select is((select count(*) from public.orders), 0::bigint, 'it reads no orders');
select is((select count(*) from public.print_jobs), 0::bigint, 'nor the tickets directly');
select throws_ok($$ select count(*) from public.shop_sounds $$, '42501', null, 'nor the sounds');
select throws_ok($$ select public.shop_device_view() $$, '42501', null, 'nor the admin page');
select throws_ok($$ select public.shop_device_command('restart') $$, '42501', null, 'and presses no buttons');
select throws_ok($$ select public.play_sound('bolt_arrived') $$, '42501', null, 'nor sends sounds');
select throws_ok($$ select * from public.staff_directory() $$, '42501', null, 'nor sees the staff');
select is((select count(*) from public.app_settings) + (select count(*) from public.suggestion_hidden) + (select count(*) from public.quick_notes), 0::bigint, 'nor the settings and notes');
select is((select count(*) from public.menu_items) + (select count(*) from public.shared_items), 0::bigint, 'nor the menu');
select is((select count(*) from storage.objects where bucket_id in ('employee-photos', 'menu_items')), 0::bigint, 'nor the photos');

select pg_temp.who('device', '["pos"]');
select ok((select count(*) from public.menu_items) > 0, 'a POS device still reads the menu');
select pg_temp.who('device', '["menu", "print"]');
select ok((select count(*) from public.menu_items) > 0, 'and so does one that also has the menu');

select pg_temp.who('staff');
select lives_ok($$ select public.play_sound('bolt_arrived', 'zz1') $$, 'staff send a sound');
select throws_ok($$ select public.play_sound('no such') $$, 'P0001', 'Unknown sound', 'but not just anything');
select throws_ok($$ select public.device_take('print_jobs') $$, '42501', null, 'staff take no jobs');
select public.play_sound('bolt_arrived', 'zz2');
select pg_temp.who('admin');
select throws_ok($$ select public.device_take('print_jobs') $$, '42501', null, 'nor does an admin');

select pg_temp.who('device', '["print"]');
select isnt(public.device_take('shop_sounds'), null, 'a waiting sound is handed over');
select is(pg_temp.sounds('failed') || '/' || pg_temp.sounds('printing'), '1/1', 'the same sound waiting twice plays once');
select is(public.device_beat(true, '1.0.0', null, true) ->> 'volume', pg_temp.vol()::text, 'a beat answers with the volume');

select ok(public.device_beat(true, '1.0.0') -> 'work' ? 'shop_sounds' is false, 'and names no queue that is empty');
select public.device_tested(true);
select pg_temp.who('admin');
select is(public.shop_device_view() -> 'sounds' -> 0 ->> 'state', 'played', 'a test is the last sound');
select isnt(public.shop_device_command('test_print'), null, 'a press');
select is(public.shop_device_view() ->> 'online', 'true', 'online after a beat');
select lives_ok($$ select public.shop_device_volume(35) $$, 'the volume is set');
select is(pg_temp.vol(), 35, 'and kept');
select throws_ok($$ select public.shop_device_volume(101) $$, '23514', null, 'up to 100');
select throws_ok($$ select public.shop_device_command('format') $$, '23514', null, 'only the known buttons');
select set_config('zz.cmd', public.shop_device_command('test_print')::text, true);
select is(public.shop_device_view(current_setting('zz.cmd')::uuid) -> 'command' ->> 'status', 'pending', 'a press can be followed');
select * from finish();
rollback;
