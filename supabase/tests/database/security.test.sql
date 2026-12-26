-- What the public can reach (2026-12-25). Any new table or function open to anon fails here.
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

select is((select string_agg(relname, ', ') from pg_class where relnamespace = 'public'::regnamespace and relkind in ('r', 'p') and not relrowsecurity),
  null, 'every table has row level security');
select is((select string_agg(distinct table_name, ', ') from information_schema.role_table_grants where grantee in ('anon', 'PUBLIC') and table_schema = 'public'),
  null, 'the public has no rights on any table or view');
select is((select string_agg(distinct table_name, ', ') from information_schema.role_table_grants
           where grantee = 'authenticated' and table_schema = 'public' and privilege_type in ('TRUNCATE', 'REFERENCES', 'TRIGGER')),
  null, 'signed-in users cannot empty a table');
select is((select array_agg(proname::text order by proname::text) from pg_proc p where pronamespace = 'public'::regnamespace
             and has_function_privilege('anon', p.oid, 'execute')
             and not exists (select 1 from pg_depend d where d.objid = p.oid and d.deptype = 'e')),
  array['get_order_status', 'order_page_history', 'order_page_mark', 'order_page_menu'], 'the public runs only the four link-locked functions');
select is((select string_agg(proname, ', ') from pg_proc where pronamespace = 'public'::regnamespace and prosecdef
             and coalesce(array_to_string(proconfig, ','), '') !~ 'search_path'),
  null, 'every owner-rights function pins its search path');
select is((select string_agg(policyname, ', ') from pg_policies where schemaname in ('public', 'storage', 'realtime') and roles && array['anon', 'public']::name[]),
  null, 'no policy lets the public in');
select is((select string_agg(id, ', ') from storage.buckets where id in ('menu_items', 'pillow') and (allowed_mime_types is null or 'image/svg+xml' = any (allowed_mime_types))),
  null, 'picture buckets take pictures only');

set local role anon;
select is(public.order_page_menu('wrong-token'), null, 'a wrong link gets no menu');
select is(public.order_page_history('wrong-token'), null, 'a wrong link gets no orders');
select is(public.get_order_status(repeat('x', 32)), null, 'a wrong link gets no status');
select throws_ok($$ select public.rate_ok('k', 1, 60) $$, '42501', null, 'the public cannot touch the counters');
reset role;

select is(array[public.rate_ok('t', 2, 3600), public.rate_ok('t', 2, 3600), public.rate_ok('t', 2, 3600)], array[true, true, false], 'the third try over a limit of two is refused');
select ok(public.rate_ok('other', 2, 3600), 'another key has its own count');

insert into auth.users (id, email) values ('b9000000-0000-0000-0000-000000000001', 'gone@pin.test'), ('b9000000-0000-0000-0000-000000000002', 'stays@pin.test');
insert into public.employees (id, name, phone, daily_rate, is_active) values ('e9000000-0000-0000-0000-000000000001', 'Gone', '0800000091', 400, true), ('e9000000-0000-0000-0000-000000000002', 'Stays', '0800000092', 400, true);
insert into public.shop_accounts (id, username, kind, employee_id) values
  ('b9000000-0000-0000-0000-000000000001', 'gone9', 'staff', 'e9000000-0000-0000-0000-000000000001'),
  ('b9000000-0000-0000-0000-000000000002', 'stays9', 'staff', 'e9000000-0000-0000-0000-000000000002');
insert into auth.sessions (id, user_id) values (gen_random_uuid(), 'b9000000-0000-0000-0000-000000000001'), (gen_random_uuid(), 'b9000000-0000-0000-0000-000000000002');
update public.employees set phone = '0800000093' where id = 'e9000000-0000-0000-0000-000000000001';
select is((select count(*)::int from auth.sessions where user_id = 'b9000000-0000-0000-0000-000000000001'), 1, 'another edit keeps them signed in');
update public.employees set is_active = false where id = 'e9000000-0000-0000-0000-000000000001';
select is((select count(*)::int from auth.sessions where user_id = 'b9000000-0000-0000-0000-000000000001'), 0, 'inactive: signed out everywhere');
select is((select count(*)::int from auth.sessions where user_id = 'b9000000-0000-0000-0000-000000000002'), 1, 'nobody else is signed out');
select hasnt_function('public', 'pillow_gemini_key', 'the old AI key function is gone');

select * from finish();
rollback;
