-- Closing stock: the shift's leftovers report, one a day. Record only: it never changes a stock count.
begin;
create extension if not exists pgtap with schema extensions;
select plan(38);

delete from vault.secrets where name in ('project_url', 'telegram_secret');
select vault.create_secret('http://functions.test', 'project_url');
select vault.create_secret('s3cret', 'telegram_secret');

insert into auth.users (id, email) values ('cd000000-0000-0000-0000-000000000001', 'c1@local.test'), ('cd000000-0000-0000-0000-000000000002', 'c2@local.test'),
  ('cd000000-0000-0000-0000-000000000009', 'cboss@local.test');
insert into public.employees (id, name, phone, salary, is_active) values
  ('ce000000-0000-0000-0000-000000000001', 'Zz Closer', '1', 1, true), ('ce000000-0000-0000-0000-000000000002', 'Zz Fixer', '2', 1, true);
insert into public.shop_accounts (id, username, kind, employee_id) values
  ('cd000000-0000-0000-0000-000000000001', 'clone', 'staff', 'ce000000-0000-0000-0000-000000000001'),
  ('cd000000-0000-0000-0000-000000000002', 'cltwo', 'staff', 'ce000000-0000-0000-0000-000000000002');

create function pg_temp.who(n int, role text default 'staff') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'cd000000-0000-0000-0000-00000000000' || n,
    'email', n || '@private.test', 'role', 'authenticated', 'app_metadata', jsonb_build_object('role', role))::text, true);
$$;
create function pg_temp.it(n int) returns uuid language sql as $$ select ('c1000000-0000-0000-0000-00000000000' || n)::uuid $$;
create function pg_temp.line(n int, s text, a text default null) returns jsonb language sql as $$
  select jsonb_build_object('id', pg_temp.it(n), 'state', s, 'amount', a) $$;
create function pg_temp.sent() returns jsonb language sql as $$
  select coalesce(jsonb_agg(convert_from(body, 'utf8')::jsonb -> 'extra' order by id), '[]') from net.http_request_queue
  where convert_from(body, 'utf8')::jsonb ->> 'kind' = 'closing_stock' $$;
create function pg_temp.report(d date) returns public.closing_reports language sql as $$ select r from public.closing_reports r where r.day = d $$;
grant execute on all functions in schema pg_temp to authenticated;

select ok((select count(*) from public.closing_items) >= 14, 'starts with the 14 lines of the paper sheet');
select is((select value -> 'permissions' -> 'staff' ? '/closing-stock' from public.app_settings where key = 'sidebar_permissions'
  and value ? 'permissions'), (select true from public.app_settings where key = 'sidebar_permissions' and value ? 'permissions'), 'on for staff where pages were saved');

delete from public.closing_reports;
delete from public.closing_items;
insert into public.shared_items (id, name_burmese, counted, stock_count, stock_set_at) values ('cf000000-0000-0000-0000-000000000001', 'Zz drumstick', true, 3, now());
insert into public.closing_items (id, name, unit, position, stock_kind, stock_id) values
  (pg_temp.it(1), 'Zz Drum', '', 2, 'shared', 'cf000000-0000-0000-0000-000000000001'),
  (pg_temp.it(2), 'Zz Onion', 'kg', 1, null, null),
  (pg_temp.it(3), 'Zz Gone', '', 3, null, null);

-- ── Staff fill it in ──
set local role authenticated;
select pg_temp.who(1);
select is((select count(*)::int from public.closing_items), 0, 'staff read it through the function only');
select is(public.closing_sheet() ->> 'day', public.closing_day()::text, 'the sheet is today''s');
select is(public.closing_sheet() -> 'report', 'null'::jsonb, 'nothing saved yet');
select is((select string_agg(i ->> 'name', ', ') from jsonb_array_elements(public.closing_sheet() -> 'items') i), 'Zz Onion, Zz Drum, Zz Gone', 'in the admin''s order');
select is(public.closing_sheet() -> 'items' -> 1 -> 'app', '3'::jsonb, 'the app''s number for a counted item');
select is(public.closing_sheet() -> 'items' -> 0 -> 'app', 'null'::jsonb, 'none for the rest');
select throws_ok($$select public.closing_sheet(public.closing_day() - 1)$$, '42501', null, 'staff see today only');
select throws_ok($$select public.save_closing(public.closing_day() - 1, jsonb_build_array(pg_temp.line(1, 'out')), null)$$, 'P0001', 'A new day has started. Reload the page', 'staff save today only');
select throws_ok($$select public.save_closing(public.closing_day(), '[]', null)$$, 'P0001', 'Nothing to save', 'not an empty one');
select throws_ok($$select public.save_closing(public.closing_day(), jsonb_build_array(pg_temp.line(1, 'maybe')), null)$$, 'P0001', 'Bad request', 'a known state');
select throws_ok($$select public.save_closing(public.closing_day(), jsonb_build_array(pg_temp.line(9, 'out')), null)$$, 'P0001', 'Bad request', 'a known item');
select throws_ok($$select public.save_closing(public.closing_day(), jsonb_build_array(pg_temp.line(1, 'out'), pg_temp.line(1, 'left')), null)$$, 'P0001', 'Bad request', 'each item once');
select throws_ok($$select public.save_closing(public.closing_day(), jsonb_build_array(pg_temp.line(1, 'left', 'lots')), null)$$, 'P0001', 'Use a number like 3, 1.5 or 1/3', 'an amount is a number');

select lives_ok($$select public.save_closing(public.closing_day(), jsonb_build_array(pg_temp.line(1, 'left', '11'), pg_temp.line(2, 'left', '1/3'), pg_temp.line(3, 'none', '5')), null)$$, 'saved');
reset role;
select is((pg_temp.report(public.closing_day())).saved_name, 'Zz Closer', 'with who saved it');
select is((pg_temp.report(public.closing_day())).lines, jsonb_build_array(
  jsonb_build_object('id', pg_temp.it(2), 'state', 'left', 'amount', '1/3', 'unit', 'kg', 'app', null),
  jsonb_build_object('id', pg_temp.it(1), 'state', 'left', 'amount', '11', 'unit', '', 'app', 3),
  jsonb_build_object('id', pg_temp.it(3), 'state', 'none', 'amount', null, 'unit', '', 'app', null)), 'the app''s number is kept with it; not made has no amount');
select is((select stock_count from public.shared_items where id = 'cf000000-0000-0000-0000-000000000001'), 3, 'the stock count is untouched');
select is(pg_temp.sent(), jsonb_build_array(jsonb_build_object('day', public.closing_day(), 'first', true)), 'Wobble is told once');

-- ── A correction ──
set local role authenticated;
select pg_temp.who(2);
select throws_ok($$select public.save_closing(public.closing_day(), jsonb_build_array(pg_temp.line(1, 'out')), null)$$, 'P0001', 'Zz Closer saved this first. Check it, then change it', 'nobody overwrites a report they have not seen');
select lives_ok($$select public.save_closing(public.closing_day(), jsonb_build_array(pg_temp.line(1, 'left', '12'), pg_temp.line(2, 'out')), (public.closing_sheet() -> 'report' ->> 'saved_at')::timestamptz)$$, 'anyone corrects it that day');
reset role;
select is((select count(*)::int from public.closing_reports), 1, 'still one report');
select is(pg_temp.sent() -> 1 -> 'first', 'false'::jsonb, 'Wobble updates its message');
select is(public.closing_report(public.closing_day()) - 'saved_at', jsonb_build_object('day', public.closing_day(), 'by', 'Zz Fixer', 'telegram_id', null, 'lines', jsonb_build_array(
  jsonb_build_object('name', 'Zz Onion', 'state', 'out', 'amount', null, 'unit', 'kg', 'app', null),
  jsonb_build_object('name', 'Zz Drum', 'state', 'left', 'amount', '12', 'unit', '', 'app', 3))), 'what Wobble reads');

-- ── Admins: old days and items ──
insert into public.closing_reports (day, lines, saved_name) values (public.closing_day() - 1, jsonb_build_array(
  jsonb_build_object('id', pg_temp.it(1), 'state', 'left', 'amount', '7', 'unit', 'pcs', 'app', 9)), 'Zz Closer');
set local role authenticated;
select pg_temp.who(9, 'admin');
select lives_ok($$select public.save_closing(public.closing_day() - 1, jsonb_build_array(pg_temp.line(1, 'left', '8')), (public.closing_sheet(public.closing_day() - 1) -> 'report' ->> 'saved_at')::timestamptz)$$, 'an admin corrects an old day');
select is((pg_temp.report(public.closing_day() - 1)).saved_name, 'Admin', 'an admin with no staff record is "Admin", never their email');
select is((pg_temp.report(public.closing_day() - 1)).lines -> 0, jsonb_build_object('id', pg_temp.it(1), 'state', 'left', 'amount', '8', 'unit', 'pcs', 'app', 9), 'its app number and unit stay');
select lives_ok($$select public.save_closing(public.closing_day() - 2, jsonb_build_array(pg_temp.line(1, 'out')), null)$$, 'and fills in a missed one');
select pg_temp.who(8);
select is(public.save_closing(public.closing_day(), jsonb_build_array(pg_temp.line(1, 'out')), (public.closing_sheet() -> 'report' ->> 'saved_at')::timestamptz) -> 'report' ->> 'saved_name', '8', 'nor is a staff login without one');
select pg_temp.who(9, 'admin');
select throws_ok($$select public.save_closing(public.closing_day() + 1, jsonb_build_array(pg_temp.line(1, 'out')), null)$$, 'P0001', 'Bad request', 'never tomorrow');
update public.closing_items set removed_at = now() where id = pg_temp.it(1);
select is((select string_agg(i ->> 'name', ', ') from jsonb_array_elements(public.closing_sheet(public.closing_day() - 3) -> 'items') i), 'Zz Onion, Zz Gone', 'a removed item is no longer asked for');
select is((select string_agg(i ->> 'name', ', ') from jsonb_array_elements(public.closing_sheet(public.closing_day() - 1) -> 'items') i), 'Zz Drum', 'but an old report keeps it, and asks for nothing else');
select throws_ok($$delete from public.closing_items$$, '42501', null, 'items are never deleted');
reset role;
select is(jsonb_array_length(pg_temp.sent()), 4, 'a missed day filled in late is not announced');

-- ── Everyone else ──
set local role authenticated;
select pg_temp.who(1, 'device');
select throws_ok($$select public.closing_sheet()$$, '42501', null, 'not for devices');
select throws_ok($$select public.closing_report(public.closing_day())$$, '42501', null, 'Wobble''s copy is for the server only');
reset role;
set local role anon;
select throws_ok($$select public.closing_sheet()$$, '42501', null, 'nor signed out');
reset role;

select * from finish();
rollback;
