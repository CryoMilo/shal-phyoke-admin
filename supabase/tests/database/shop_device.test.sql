-- The shop laptop's window: tells what print-bridge does, reads nothing else; admins see it and press its buttons.
begin;
create extension if not exists pgtap with schema extensions;
select plan(55);

delete from public.shop_sounds;
delete from public.shop_device_commands;
update public.shop_device set seen_at = null;
insert into public.menu_items (name_burmese, name_english, price, category) values ('zz', 'zz dish', 1, 'Rice');
insert into storage.objects (bucket_id, name) values ('employee-photos', 'zz.jpg');
create function pg_temp.who(role text, modules text default '[]') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', gen_random_uuid(), 'role', 'authenticated', 'app_metadata', jsonb_build_object('role', role, 'allowed_modules', modules::jsonb))::text, true) $$;
create function pg_temp.sounds(s text) returns bigint language sql security definer as $$ select count(*) from public.shop_sounds where status = s and title like 'zz%' $$;
create function pg_temp.tests() returns bigint language sql security definer as $$ select count(*) from public.print_jobs where order_no = 'TEST' and created_at = now() $$;
create function pg_temp.age(s text) returns void language sql security definer as $$ update public.shop_sounds set created_at = created_at - interval '3 minutes' where title = s $$;
create function pg_temp.vol() returns int language sql security definer as $$ select volume from public.shop_device $$;
create function pg_temp.closed() returns boolean language sql security definer as $$ select public.shop_closed() $$;
grant execute on all functions in schema pg_temp to authenticated;

set local role authenticated;
select pg_temp.who('device', '["print"]');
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
select throws_ok($$ select public.device_command() $$, '42501', null, 'staff take no button presses');
select throws_ok($$ select public.device_heard('bolt', '', true) $$, '42501', null, 'nor say what played');
select throws_ok($$ select public.device_test('print') $$, '42501', null, 'nor send tests as the laptop');
select pg_temp.who('admin');
select throws_ok($$ select public.device_beat(true, true, '1') $$, '42501', null, 'nor does an admin');

select pg_temp.who('device', '["print"]');
select is(public.device_beat(true, true, '1.0', null, true) ->> 'volume', pg_temp.vol()::text, 'a beat answers with the volume');
select is(pg_temp.sounds('pending'), 0::bigint, 'sounds from before it was there are not called missed');
select pg_temp.who('staff');
select public.play_sound('bolt_arrived', 'zz2');
select public.play_sound('stock_check', 'zz3');
select public.play_sound('makro_arrived', 'zz4');
select pg_temp.who('device', '["print"]');
select public.device_heard('bolt_arrived', 'zz2', true);
select is(pg_temp.sounds('done') || '/' || pg_temp.sounds('pending'), '1/2', 'played');
select public.device_heard('bolt_arrived', '', false);
select is(pg_temp.sounds('failed') || '/' || pg_temp.sounds('done'), '1/0', 'an error after all');
select public.device_heard('bolt_arrived', 'zz5', true);
select is(pg_temp.sounds('done'), 1::bigint, 'a delivery slip''s own sound is added');
select pg_temp.age('zz3');
select is((select string_agg(x ->> 'title' || ' ' || (x ->> 'status'), ', ' order by x ->> 'title') from jsonb_array_elements(public.device_sounds()) x where x ->> 'title' in ('zz3', 'zz4')),
  'zz3 failed, zz4 pending', 'a sound print-bridge never played is missed after 2 minutes');
select lives_ok($$ select public.device_test('print') $$, 'a test ticket');
select is(pg_temp.tests(), 1::bigint, 'goes to the kitchen queue');
select throws_ok($$ select public.device_test('payslip') $$, 'P0001', 'Unknown test', 'only the two tests');
select public.device_test('sound');
select public.device_heard('bolt', 'Test sound', true);

select pg_temp.who('admin');
select is(public.shop_device_view() -> 'sounds' -> 0 ->> 'state', 'played', 'a test is the last sound');
select is((public.shop_device_view() ->> 'online') || (public.shop_device_view() ->> 'running'), 'truetrue', 'online and running after a beat');
select lives_ok($$ select public.shop_device_volume(35) $$, 'the volume is set');
select is(pg_temp.vol(), 35, 'and kept');
select throws_ok($$ select public.shop_device_volume(101) $$, '23514', null, 'up to 100');
select throws_ok($$ select public.shop_device_command('format') $$, '23514', null, 'only the known buttons');
select set_config('zz.cmd', public.shop_device_command('test_print')::text, true);
select is(public.shop_device_view(current_setting('zz.cmd')::uuid) -> 'command' ->> 'status', 'pending', 'a press can be followed');
select pg_temp.who('device', '["print"]');
select is(public.device_command() ->> 'command', 'volume', 'the laptop takes the oldest press');
select is(public.device_command() ->> 'command', 'test_print', 'then the next');
select public.device_command_done(current_setting('zz.cmd')::uuid, true);
select is(public.device_command(), null, 'and none twice');
select pg_temp.who('admin');
select is(public.shop_device_view(current_setting('zz.cmd')::uuid) -> 'command' ->> 'status', 'done', 'and says how it went');
select is(public.shop_device_view(current_setting('zz.cmd')::uuid) -> 'command' ->> 'note', null, 'an older window sends no note');

-- Updating the print programs
select is(public.shop_device_view() ->> 'code_at', null, 'an older window says nothing about their version');
create function pg_temp.press(c text) returns text language plpgsql as $$ begin perform public.shop_device_command(c); return 'sent'; exception when others then return sqlerrm; end $$;
select is(pg_temp.press('update_code') || pg_temp.press('back_code'), case when pg_temp.closed() then 'sentsent' else 'The shop is openThe shop is open' end, 'only while the shop is closed');
select pg_temp.who('staff');
select is(pg_temp.press('update_code'), 'Not allowed', 'staff can''t update them');
select pg_temp.who('device', '["print"]');
select public.device_beat(true, true, '1.1', null, false, '2026-12-30 22:41+07', '2026-12-29 10:00+07');
select pg_temp.who('admin');
select set_config('zz.cmd', public.shop_device_command('restart')::text, true);
select is((select (v ->> 'code_at')::timestamptz > (v ->> 'back_at')::timestamptz from public.shop_device_view() v), true, 'the page gets both versions');
reset role;
delete from public.shop_device_commands where id <> current_setting('zz.cmd')::uuid;
set local role authenticated;
select pg_temp.who('device', '["print"]');
select public.device_command();
select public.device_command_done(current_setting('zz.cmd')::uuid, false, 'undone');
select pg_temp.who('admin');
select is(public.shop_device_view(current_setting('zz.cmd')::uuid) -> 'command' ->> 'note', 'undone', 'and why it did not work');
reset role;
select is((select string_agg(public.shop_closed(t::timestamptz)::text, ' ' order by t) from unnest(array['2026-12-30 08:59+07', '2026-12-30 09:00+07', '2026-12-30 21:59+07', '2026-12-30 22:00+07', '2027-01-03 12:00+07']) t),
  'true false false true true', 'closed from 22:00 to 9:00 and on Sunday');
select ok(not has_function_privilege('anon', 'public.device_beat(boolean, boolean, text, text, boolean, timestamptz, timestamptz)', 'execute')
  and not has_function_privilege('anon', 'public.device_command_done(uuid, boolean, text)', 'execute')
  and not has_function_privilege('anon', 'public.shop_device_cancel_update()', 'execute'), 'not without a login');

-- Saved while the laptop is off
create function pg_temp.save(p_ago interval) returns void language sql as $$
  delete from public.shop_device_commands; insert into public.shop_device_commands (command, saved, created_at) values ('update_code', true, now() - p_ago) $$;
create function pg_temp.saved(k text) returns text language sql as $$ select public.shop_device_view() -> 'saved' ->> k $$;
select pg_temp.save('0');
delete from public.shop_device_commands;
update public.shop_device set seen_at = now() - interval '10 hours';
select pg_temp.who('admin');
select pg_temp.press('update_code');
select pg_temp.press('update_code');
select is((select count(*) from public.shop_device_commands where saved), case when pg_temp.closed() then 1 else 0 end::bigint, 'pressed while the laptop is off it is saved, once');
update public.shop_device set seen_at = now();
delete from public.shop_device_commands;
select pg_temp.press('update_code');
select is((select count(*) from public.shop_device_commands where saved), 0::bigint, 'not while the laptop is on');
select pg_temp.save('12 hours');
select is(pg_temp.saved('status'), 'pending', 'the page shows it waiting');
select pg_temp.who('staff');
select throws_ok($$ select public.shop_device_cancel_update() $$, '42501', null, 'staff can''t cancel it');
select pg_temp.who('device', '["print"]');
select is(public.device_command() ->> 'saved', 'true', 'the laptop still gets it the next morning');
select is(public.device_command(), null, 'once');
select pg_temp.who('admin');
select is(pg_temp.saved('status'), 'failed', 'one taken and never answered was cut off');
select pg_temp.save('12 hours');
select public.shop_device_cancel_update();
select is(pg_temp.saved('status'), null, 'cancelled');
insert into public.shop_device_commands (command, created_at) values ('restart', now() - interval '3 minutes');
select pg_temp.who('device', '["print"]');
select is(public.device_command(), null, 'other old presses are still forgotten');
select * from finish();
rollback;
