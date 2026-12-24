-- Order mistakes: split by salary between the people responsible, onto a payslip that isn't paid yet.
begin;
create extension if not exists pgtap with schema extensions;
select plan(35);

insert into auth.users (id, email) values
  ('bd000000-0000-0000-0000-000000000001', 'm1@local.test'), ('bd000000-0000-0000-0000-000000000009', 'mboss@local.test');
insert into public.employees (id, name, phone, salary, daily_rate, is_active) values
  ('ed000000-0000-0000-0000-000000000001', 'One', '1', 15000, null, true),
  ('ed000000-0000-0000-0000-000000000002', 'Two', '2', 12000, null, true),
  ('ed000000-0000-0000-0000-000000000003', 'Three', '3', 9000, null, true),
  ('ed000000-0000-0000-0000-000000000004', 'Daily', '4', null, 500, true),
  ('ed000000-0000-0000-0000-000000000005', 'Free', '5', 0, null, true);
insert into public.shop_accounts (id, username, kind, employee_id) values
  ('bd000000-0000-0000-0000-000000000001', 'mione', 'staff', 'ed000000-0000-0000-0000-000000000001');
update public.app_settings set value = jsonb_set(value, '{openingDays}', '[1,2,3,4,5,6]') where key = 'sidebar_permissions';

create function pg_temp.who(n int, role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bd000000-0000-0000-0000-00000000000' || n,
    'role', 'authenticated', 'app_metadata', jsonb_build_object('role', role))::text, true);
$$;
create function pg_temp.emp(n int) returns uuid language sql as $$ select ('ed000000-0000-0000-0000-00000000000' || n)::uuid $$;
create function pg_temp.shares(m uuid) returns int[] language sql as $$
  select array_agg(amount order by employee_id) from public.staff_mistake_shares where mistake_id = m $$;
create function pg_temp.months(m uuid) returns date[] language sql as $$
  select array_agg(pay_month order by employee_id) from public.staff_mistake_shares where mistake_id = m $$;
grant execute on all functions in schema pg_temp to authenticated;
create temp table made (k text primary key, id uuid);
grant all on made to authenticated;

set local role authenticated;
select pg_temp.who(9, 'admin');
insert into made select 'a', public.save_mistake(null, ' Wrong order sent ', 500, '2026-10-23', '1042', array[pg_temp.emp(1), pg_temp.emp(2), pg_temp.emp(3)]);
select is(pg_temp.shares((select id from made where k = 'a')), array[208, 167, 125], '฿500 by salary');
select is(pg_temp.months((select id from made where k = 'a')), array['2026-10-01', '2026-10-01', '2026-10-01']::date[], 'on that month''s payslips');
select is((select what from public.staff_mistakes where id = (select id from made where k = 'a')), 'Wrong order sent', 'the reason is trimmed');

-- 27 open days in October 2026 x 500 = 13,500, next to 15,000.
insert into made select 'b', public.save_mistake(null, 'Bag', 570, '2026-10-05', null, array[pg_temp.emp(1), pg_temp.emp(4)]);
select is(pg_temp.shares((select id from made where k = 'b')), array[300, 270], 'a daily rate counts as rate x open days');
insert into made select 'c', public.save_mistake(null, 'Cup', 100, '2026-10-05', '', array[pg_temp.emp(1), pg_temp.emp(2), pg_temp.emp(3), pg_temp.emp(4)]);
select is((select sum(amount)::int from public.staff_mistake_shares where mistake_id = (select id from made where k = 'c')), 100, 'awkward splits still add up');
select is((select order_ref from public.staff_mistakes where id = (select id from made where k = 'c')), null, 'no order is stored as nothing');
insert into made select 'd', public.save_mistake(null, 'Lid', 350, '2026-10-05', null, array[pg_temp.emp(5)]);
select is(pg_temp.shares((select id from made where k = 'd')), array[350], 'someone with no salary alone pays it all');
insert into made select 'e', public.save_mistake(null, 'Same twice', 90, '2026-10-05', null, array[pg_temp.emp(1), pg_temp.emp(1)]);
select is(pg_temp.shares((select id from made where k = 'e')), array[90], 'the same person twice counts once');

select throws_ok($$select public.save_mistake(null, 'x', 0, '2026-10-05', null, array[pg_temp.emp(1)])$$, 'P0001', 'Enter the amount', 'no amount');
select throws_ok($$select public.save_mistake(null, ' ', 5, '2026-10-05', null, array[pg_temp.emp(1)])$$, 'P0001', 'Say what happened', 'no reason');
select throws_ok($$select public.save_mistake(null, 'x', 5, '2026-10-05', null, '{}')$$, 'P0001', 'Choose who is responsible', 'nobody');
select throws_ok($$select public.save_mistake(null, 'x', 5, '2026-10-05', null, array[gen_random_uuid()])$$, 'P0001', 'Choose who is responsible', 'an unknown person');
select throws_ok($$select public.save_mistake(null, 'x', 5, (now() at time zone 'Asia/Bangkok')::date + 1, null, array[pg_temp.emp(1)])$$, 'P0001', 'That day hasn''t come yet', 'tomorrow');

-- Editing splits again.
select is(public.save_mistake((select id from made where k = 'a'), 'Wrong order', 270, '2026-10-23', '1042', array[pg_temp.emp(1), pg_temp.emp(2)]),
  (select id from made where k = 'a'), 'an edit keeps its id');
select is(pg_temp.shares((select id from made where k = 'a')), array[150, 120], 'and splits again');
select throws_ok($$select public.save_mistake(gen_random_uuid(), 'x', 5, '2026-10-05', null, array[pg_temp.emp(1)])$$, 'P0001', 'This mistake was deleted', 'editing one that is gone');

-- Payslips. One's October has 150 + 300 + 100's share + 90.
reset role;
create temp table one_lines as
  select jsonb_agg(jsonb_build_object('kind', 'mistake', 'id', mistake_id, 'amount', -amount)) l
  from public.staff_mistake_shares where employee_id = pg_temp.emp(1) and amount > 0;
grant select on one_lines to authenticated;
insert into public.payslips (id, employee_id, month, pay_method, net, lines) values
  ('dd000000-0000-0000-0000-000000000001', pg_temp.emp(1), '2026-10-01', 'cash', 1, '[]');
set local role authenticated;
select throws_ok($$select public.mark_payslip_paid('dd000000-0000-0000-0000-000000000001')$$, 'P0001',
  'The mistakes on this payslip changed. Open it, check it and save first', 'a payslip missing a mistake can''t be paid');
update public.payslips set lines = jsonb_build_array(jsonb_build_object('kind', 'mistake', 'id', gen_random_uuid(), 'amount', -5)) || (select l from one_lines)
  where id = 'dd000000-0000-0000-0000-000000000001';
select throws_ok($$select public.mark_payslip_paid('dd000000-0000-0000-0000-000000000001')$$, 'P0001', null, 'nor with a deleted mistake on it');
update public.payslips set lines = (select l from one_lines) where id = 'dd000000-0000-0000-0000-000000000001';
select lives_ok($$select public.mark_payslip_paid('dd000000-0000-0000-0000-000000000001')$$, 'saved with them: paid');
select throws_ok($$select public.delete_mistake((select id from made where k = 'a'))$$, 'P0001', 'Part of this is already paid, so it can''t be changed', 'no deleting after pay');
select throws_ok($$select public.save_mistake((select id from made where k = 'a'), 'x', 5, '2026-10-05', null, array[pg_temp.emp(2)])$$, 'P0001',
  'Part of this is already paid, so it can''t be changed', 'no editing after pay');
insert into made select 'f', public.save_mistake(null, 'Late find', 270, '2026-10-30', null, array[pg_temp.emp(1), pg_temp.emp(2)]);
select is(pg_temp.months((select id from made where k = 'f')), array['2026-11-01', '2026-10-01']::date[], 'October is paid for One, so theirs goes on November');
select lives_ok($$update public.payslips set net = 2 where id = 'dd000000-0000-0000-0000-000000000001'$$, 'a paid payslip can still be edited');

-- The month's list.
select is(jsonb_array_length(public.list_mistakes('2026-10-01')), 6, 'the month''s mistakes');
select is(public.list_mistakes('2026-10-01') -> 0 ->> 'what', 'Late find', 'newest first');
select is((select (m ->> 'locked')::boolean from jsonb_array_elements(public.list_mistakes('2026-10-01')) m where m ->> 'what' = 'Wrong order'), true, 'marked as locked once paid');
select is((select (m ->> 'locked')::boolean from jsonb_array_elements(public.list_mistakes('2026-10-01')) m where m ->> 'what' = 'Late find'), false, 'open ones are not');
select is(public.list_mistakes('2026-09-01'), '[]'::jsonb, 'an empty month');
select lives_ok($$select public.delete_mistake((select id from made where k = 'f'))$$, 'an open one can go');
select is((select count(*)::int from public.staff_mistake_shares where mistake_id = (select id from made where k = 'f')), 0, 'with its shares');

-- Staff.
select pg_temp.who(1, 'staff');
select is((select count(*)::int from public.staff_mistakes) + (select count(*)::int from public.staff_mistake_shares), 0, 'staff see no mistakes');
select throws_ok($$select public.save_mistake(null, 'x', 5, '2026-10-05', null, array[pg_temp.emp(2)])$$, '42501', null, 'staff can''t add one');
select throws_ok($$select public.list_mistakes('2026-10-01')$$, '42501', null, 'staff can''t list them');
select throws_ok($$select public.delete_mistake((select id from made where k = 'c'))$$, '42501', null, 'staff can''t delete one');
select pg_temp.who(9, 'admin');
select throws_ok($$insert into public.staff_mistakes (what, amount, happened_on) values ('x', 5, '2026-10-05')$$, '42501', null, 'admins only write through the functions');
select * from finish();
rollback;
