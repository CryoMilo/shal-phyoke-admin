-- Phase 4: daily expenses — migrated values, who entered it, staff limited to today and yesterday,
-- and the suggestions RPC.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);
delete from public.daily_expenses; -- the local seed's demo data; rolled back with the test

insert into auth.users (id, email) values
  ('b9000000-0000-0000-0000-000000000001', 'staff9@local.test'),
  ('b9000000-0000-0000-0000-000000000002', 'admin9@local.test');
create function pg_temp.as_user(id uuid, role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', id, 'role', 'authenticated',
    'email', case role when 'admin' then 'admin9@local.test' else 'staff9@local.test' end,
    'app_metadata', jsonb_build_object('role', role))::text, true);
$$;
grant execute on function pg_temp.as_user(uuid, text) to authenticated;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Asia/Bangkok')::date $$;
grant execute on function pg_temp.today() to authenticated;

-- Rows as postgres: an old week, yesterday, today.
insert into public.daily_expenses (id, date, description, amount, paid_by) values
  ('e9000000-0000-0000-0000-000000000001', pg_temp.today() - 7, 'Gas', 300, 'cash_drawer'),
  ('e9000000-0000-0000-0000-000000000002', pg_temp.today() - 1, 'Ice', 60, 'admin_transfer'),
  ('e9000000-0000-0000-0000-000000000003', pg_temp.today(), 'Gas ', 320, 'cash_drawer');

select col_is_null('public', 'daily_expenses', 'category', 'category is optional now');
select has_column('public', 'daily_expenses', 'recorded_by_name', 'who entered it, by name');

set local role authenticated;
select pg_temp.as_user('b9000000-0000-0000-0000-000000000001', 'staff');
select is((select count(*)::int from public.daily_expenses), 2, 'staff see only today and yesterday');
select lives_ok($$insert into public.daily_expenses (description, amount, paid_by, date)
  values ('Vegetables', 120, 'cash_drawer', (now() at time zone 'Asia/Bangkok')::date)$$, 'staff add an expense today');
select is((select recorded_by_name from public.daily_expenses where description = 'Vegetables'), 'staff9@local.test',
  'the database records who entered it');
select throws_ok($$insert into public.daily_expenses (description, amount, paid_by, date)
  values ('Old', 10, 'cash_drawer', (now() at time zone 'Asia/Bangkok')::date - 3)$$, '42501', null,
  'staff cannot add an expense to an older day');
update public.daily_expenses set amount = 999 where id = 'e9000000-0000-0000-0000-000000000001';
select is((select count(*)::int from public.daily_expenses where amount = 999), 0, 'staff cannot change an older row');
select throws_ok($$update public.daily_expenses set date = (now() at time zone 'Asia/Bangkok')::date - 5
  where id = 'e9000000-0000-0000-0000-000000000002'$$, '42501', null, 'staff cannot move a row to an older day');
update public.daily_expenses set recorded_by_name = 'someone else' where description = 'Vegetables';
select is((select recorded_by_name from public.daily_expenses where description = 'Vegetables'), 'staff9@local.test',
  'who entered it cannot be changed');

select is((select public.expense_suggestions() -> 0), '{"name":"Gas","uses":2,"last_amount":320.00,"hidden":false}'::jsonb,
  'suggestions: most used first, spelling and amount from the latest, old rows counted for staff too');
select is((select jsonb_array_length(public.expense_suggestions())), 3, 'one entry per name');

select pg_temp.as_user('b9000000-0000-0000-0000-000000000002', 'admin');
select is((select count(*)::int from public.daily_expenses), 4, 'an admin sees every day');
insert into public.suggestion_hidden (kind, text) values ('expense', 'Ice');
select is((select s -> 'hidden' from jsonb_array_elements(public.expense_suggestions()) s where s ->> 'name' = 'Ice'),
  'true'::jsonb, 'a hidden name is marked');

reset role;
set local role anon;
select throws_ok($$select public.expense_suggestions()$$, '42501', null, 'anon cannot read suggestions');

select * from finish();
rollback;
