-- Help check-in: a coworker's live photo becomes a request; Telegram hears of every request and every decision.
begin;
create extension if not exists pgtap with schema extensions;
select plan(38);

delete from vault.secrets where name in ('project_url', 'telegram_secret');
select vault.create_secret('http://functions.test', 'project_url');
select vault.create_secret('s3cret', 'telegram_secret');

insert into auth.users (id, email) values
  ('bd000000-0000-0000-0000-000000000001', 'h1@local.test'), ('bd000000-0000-0000-0000-000000000002', 'h2@local.test'),
  ('bd000000-0000-0000-0000-000000000004', 'h4@local.test'), ('bd000000-0000-0000-0000-000000000009', 'boss@local.test');
insert into public.employees (id, name, phone, salary, is_active, shift_start, shift_end) values
  ('ed000000-0000-0000-0000-000000000001', 'Zz Helper', '1', 1, true, '09:00', '18:00'),
  ('ed000000-0000-0000-0000-000000000002', 'Zz NoPhone', '2', 1, true, '10:00', '19:00'),
  ('ed000000-0000-0000-0000-000000000003', 'Zz Third', '3', 1, true, null, null),
  ('ed000000-0000-0000-0000-000000000004', 'Zz Left', '4', 1, false, null, null);
insert into public.shop_accounts (id, username, kind, employee_id) values
  ('bd000000-0000-0000-0000-000000000001', 'heone', 'staff', 'ed000000-0000-0000-0000-000000000001'),
  ('bd000000-0000-0000-0000-000000000002', 'hetwo', 'staff', 'ed000000-0000-0000-0000-000000000002'),
  ('bd000000-0000-0000-0000-000000000004', 'heleft', 'staff', 'ed000000-0000-0000-0000-000000000004');
update public.check_in_settings set lat = 13.75, lng = 100.5;

create function pg_temp.who(n int, role text default 'staff') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bd000000-0000-0000-0000-00000000000' || n,
    'role', 'authenticated', 'app_metadata', jsonb_build_object('role', role))::text, true);
$$;
create function pg_temp.emp(n int) returns uuid language sql as $$ select ('ed000000-0000-0000-0000-00000000000' || n)::uuid $$;
create function pg_temp.pic(n int, f text) returns text language sql as $$ select pg_temp.emp(n) || '/' || f || '.jpg' $$;
create function pg_temp.sent(k text) returns int language sql as $$
  select count(*)::int from net.http_request_queue where convert_from(body, 'utf8')::jsonb ->> 'kind' = k $$;
create function pg_temp.listed() returns text language sql as $$
  select string_agg(name || ' ' || kind, ', ' order by name) from public.help_check_in_list() where name like 'Zz %' $$;
grant execute on all functions in schema pg_temp to authenticated;

-- ── Photos ──
set local role authenticated;
select pg_temp.who(1);
select lives_ok($$insert into storage.objects (bucket_id, name) values ('check-in-photos', pg_temp.pic(1, 'a')), ('check-in-photos', pg_temp.pic(1, 'b')), ('check-in-photos', pg_temp.pic(1, 'c'))$$, 'staff add photos to their own folder');
select throws_ok($$insert into storage.objects (bucket_id, name) values ('check-in-photos', pg_temp.pic(2, 'x'))$$, '42501', null, 'not to anyone else''s');
select is((select count(*)::int from storage.objects where bucket_id = 'check-in-photos'), 0, 'staff cannot look at the photos');
reset role;
update storage.objects set created_at = now() - interval '3 minutes' where bucket_id = 'check-in-photos' and name = pg_temp.pic(1, 'a');

-- ── Who can be helped ──
set local role authenticated;
select is(pg_temp.listed(), 'Zz NoPhone in, Zz Third in', 'everyone not in yet, without the helper or people who left');

-- ── Asking ──
select throws_ok($$select public.help_check_in(pg_temp.emp(2), 'in', pg_temp.pic(1, 'nothing'))$$, 'P0001', 'Take the photo again', 'no photo, no request');
select throws_ok($$select public.help_check_in(pg_temp.emp(2), 'in', null)$$, 'P0001', 'Take the photo again', 'nor without naming one');
select throws_ok($$select public.help_check_in(pg_temp.emp(1), 'in', pg_temp.pic(1, 'a'))$$, 'P0001', 'Bad request', 'nobody helps themself');
select throws_ok($$select public.help_check_in(pg_temp.emp(4), 'in', pg_temp.pic(1, 'a'))$$, 'P0001', 'Bad request', 'not for someone who left');
select throws_ok($$select public.help_check_in(pg_temp.emp(2), 'out', pg_temp.pic(1, 'a'))$$, 'P0001', 'Check in first', 'no check-out before a check-in');
select is(public.help_check_in(pg_temp.emp(2), 'in', pg_temp.pic(1, 'a'), 13.7503, 100.5), now() - interval '3 minutes', 'the time is when the photo was taken');
select is(pg_temp.listed(), 'Zz Third in', 'someone waiting is left out');
select throws_ok($$select public.help_check_in(pg_temp.emp(2), 'in', pg_temp.pic(1, 'b'))$$, 'P0001', 'Already checked in', 'asked once');
select throws_ok($$select public.help_check_in(pg_temp.emp(3), 'in', pg_temp.pic(1, 'a'))$$, 'P0001', 'Take the photo again', 'one photo, one person');
select pg_temp.who(2);
select throws_ok($$select public.help_check_in(pg_temp.emp(3), 'in', pg_temp.pic(1, 'b'))$$, 'P0001', 'Take the photo again', 'someone else''s photo is refused');
select is(public.my_check_in_today() -> 'in' ->> 'status', 'waiting', 'the person sees it on their own day');
reset role;
select results_eq($$select status, via, at_shop, helped_by, photo_path from public.staff_check_ins where employee_id = pg_temp.emp(2)$$,
  $$values ('waiting', null::text, true, pg_temp.emp(1), pg_temp.pic(1, 'a'))$$, 'always a request, even at the shop');
select is(pg_temp.sent('check_in'), 1, 'Telegram is asked');

-- ── Approving ──
select ok(public.approve_check_in_telegram((select id from public.staff_check_ins where employee_id = pg_temp.emp(2)), 'Damian'), 'approved in Telegram');
select ok(not public.approve_check_in_telegram((select id from public.staff_check_ins where employee_id = pg_temp.emp(2)), 'Someone'), 'once');
select results_eq($$select status, via, added, decided_name, at from public.staff_check_ins where employee_id = pg_temp.emp(2)$$,
  $$values ('ok', 'admin', false, 'Damian', now() - interval '3 minutes')$$, 'with the time of the photo');
select is(pg_temp.sent('check_in_decided'), 1, 'and the message is updated');

set local role authenticated;
select pg_temp.who(1);
select is(pg_temp.listed(), 'Zz NoPhone out, Zz Third in', 'now they can be checked out');
select lives_ok($$select public.help_check_in(pg_temp.emp(2), 'out', pg_temp.pic(1, 'b'))$$, 'checked out the same way, with no place');
reset role;
select results_eq($$select at_shop, distance_m from public.staff_check_ins where employee_id = pg_temp.emp(2) and kind = 'out'$$, $$values (false, null::int)$$, 'the place is just unknown');
set local role authenticated;
select pg_temp.who(9, 'admin');
select is((select count(*)::int from storage.objects where bucket_id = 'check-in-photos'), 3, 'admins see the photos');
select public.decide_check_in((select id from public.staff_check_ins where employee_id = pg_temp.emp(2) and kind = 'out'), false);
reset role;
select is(pg_temp.sent('check_in_decided'), 2, 'a decision in the app updates Telegram too');

-- A time typed over a request keeps the photo.
insert into public.staff_check_ins (employee_id, work_date, kind, at, status, helped_by, photo_path)
values (pg_temp.emp(3), (now() at time zone 'Asia/Bangkok')::date - 1, 'in', now() - interval '1 day', 'waiting', pg_temp.emp(1), pg_temp.pic(1, 'c'));
set local role authenticated;
select public.add_check_in(pg_temp.emp(3), 'in', (now() at time zone 'Asia/Bangkok')::date - 1, '09:00', null);
select results_eq($$select added, helped_by, photo_path from public.staff_check_ins where employee_id = pg_temp.emp(3)$$, $$values (true, pg_temp.emp(1), pg_temp.pic(1, 'c'))$$, 'the photo stays');
reset role;
select is(pg_temp.sent('check_in_decided'), 3, 'and Telegram hears of it');
select public.auto_check_out();
insert into public.staff_check_ins (employee_id, work_date, kind, at, status) values (pg_temp.emp(1), (now() at time zone 'Asia/Bangkok')::date, 'in', now(), 'ok');
select is(pg_temp.sent('check_in'), 3, 'a check-in that passed sends nothing');

-- ── Who may not ──
set local role authenticated;
select pg_temp.who(4);
select throws_ok('select * from public.help_check_in_list()', '42501', null, 'someone who left sees no list');
select throws_ok($$select public.help_check_in(pg_temp.emp(2), 'in', 'x')$$, '42501', null, 'and cannot help');
select throws_ok($$select public.approve_check_in_telegram(gen_random_uuid(), 'x')$$, '42501', null, 'nobody approves without Telegram');
select throws_ok('select * from public.due_check_in_photos()', '42501', null, 'the photo list is private');
select throws_ok('select public.shop_distance(1, 1)', '42501', null, 'staff cannot measure the shop');
set local role anon;
select throws_ok('select * from public.help_check_in_list()', '42501', null, 'signed out: no list');
reset role;

-- ── Old photos ──
update storage.objects set created_at = now() - interval '2 days' where bucket_id = 'check-in-photos';
select is((select count(*)::int from public.due_check_in_photos() where name like pg_temp.emp(1) || '/%'), 0, 'sent photos stay');
insert into storage.objects (bucket_id, name, created_at) values ('check-in-photos', pg_temp.pic(1, 'unsent'), now() - interval '2 days');
select is((select string_agg(name, ',') from public.due_check_in_photos() where name like pg_temp.emp(1) || '/%'), pg_temp.pic(1, 'unsent'), 'a photo never sent goes after a day');
update storage.objects set created_at = now() - interval '61 days' where bucket_id = 'check-in-photos' and name = pg_temp.pic(1, 'a');
select is((select order_id from public.due_check_in_photos() where name = pg_temp.pic(1, 'a')), (select id from public.staff_check_ins where photo_path = pg_temp.pic(1, 'a')), 'the others after 60 days');

select * from finish();
rollback;
