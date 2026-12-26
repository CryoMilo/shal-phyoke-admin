-- Payslip prints: only an admin can queue or read one; the bridge finds it pending.
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

create function pg_temp.as_app(app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000003', 'role', 'authenticated', 'app_metadata', app)::text, true);
$$;
grant execute on function pg_temp.as_app(jsonb) to authenticated;

insert into public.employees (id, name, phone, hire_date, salary) values ('eeeeeeee-0000-0000-0000-000000000077', 'Test Person', '000', '2026-02-01', 15000);
insert into public.payslips (id, employee_id, month, pay_method, net)
values ('eeeeeeee-0000-0000-0000-000000000078', 'eeeeeeee-0000-0000-0000-000000000077', '2026-11-01', 'cash', 15000);

set local role authenticated;
select pg_temp.as_app('{"role":"device","allowed_modules":["pos"]}');
select throws_ok($$select public.print_payslip('eeeeeeee-0000-0000-0000-000000000078', '{"name":"x"}')$$, '42501', null, 'POS cannot print a payslip');
select pg_temp.as_app('{"role":"admin"}');
select lives_ok($$select public.print_payslip('eeeeeeee-0000-0000-0000-000000000078', '{"name":"Test Person"}')$$, 'an admin prints one');
select throws_ok($$select public.print_payslip('eeeeeeee-0000-0000-0000-000000000079', '{"name":"x"}')$$, '23503', null, 'not for a payslip that does not exist');
select throws_ok($$select public.print_payslip('eeeeeeee-0000-0000-0000-000000000078', '[]')$$, '23514', null, 'the slip must be an object');
select is((select count(*)::int from public.payslip_prints where payslip_id = 'eeeeeeee-0000-0000-0000-000000000078'), 1, 'an admin can look');
select throws_ok($$insert into public.payslip_prints (payslip_id, slip) values ('eeeeeeee-0000-0000-0000-000000000078', '{}')$$, '42501', null, 'nobody writes the queue directly');
select pg_temp.as_app('{"role":"device","allowed_modules":["pos"]}');
select is((select count(*)::int from public.payslip_prints), 0, 'POS cannot read them');
reset role;
select results_eq($$select status, slip->>'name' from public.payslip_prints where payslip_id = 'eeeeeeee-0000-0000-0000-000000000078'$$, $$values ('pending', 'Test Person')$$, 'queued once, pending, as sent');
select ok(not has_table_privilege('anon', 'public.payslip_prints', 'select') and not has_function_privilege('anon', 'public.print_payslip(uuid, jsonb)', 'execute'), 'nothing for visitors');

select * from finish();
rollback;
