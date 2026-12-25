-- Overheads: admin-only lines and records, month carry-forward.
begin;
create extension if not exists pgtap with schema extensions;
select plan(10);

create function pg_temp.as_app(app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000002', 'role', 'authenticated', 'app_metadata', app)::text, true);
$$;
grant execute on function pg_temp.as_app(jsonb) to authenticated;

set local role authenticated;
select pg_temp.as_app('{"role":"staff"}');
select throws_ok($$select public.ensure_overhead_month('2026-12-01')$$, '42501', null, 'staff cannot open overheads');
select is((select count(*)::int from public.overhead_lines), 0, 'staff see no lines');

select pg_temp.as_app('{"role":"admin"}');
select lives_ok($$select public.ensure_overhead_month('2026-12-15')$$, 'an admin opens December');
select is((select sum(estimate)::int from public.overhead_lines where month = '2026-12-01' and sector = 'groceries'), 200000, 'the first month starts with ฿200,000 of groceries');

update public.overhead_lines set estimate = 9000 where month = '2026-12-01' and name = 'Electricity';
select public.ensure_overhead_month('2027-01-01');
select is((select estimate::int from public.overhead_lines where month = '2027-01-01' and name = 'Electricity'), 9000, 'January carries December''s estimates');

insert into public.overhead_lines (month, sector, name, estimate, position) values ('2027-01-01', 'bills', 'Phone', 600, 7);
select public.ensure_overhead_month('2027-02-01');
select is((select estimate::int from public.overhead_lines where month = '2027-02-01' and name = 'Phone'), 600, 'a category an admin adds comes along to the next month');

select throws_ok($$insert into public.overhead_records (line_id, amount) select id, 100 from public.overhead_lines where month = '2026-12-01' and name = 'Makro'$$,
  '23514', null, 'a record needs a paid or due date');
insert into public.overhead_records (line_id, amount, paid_date) select id, 22500, '2026-12-11' from public.overhead_lines where month = '2026-12-01' and name = 'Makro';
select is((select count(*)::int from public.overhead_records where created_by is not null), 1, 'a record keeps who added it');

select pg_temp.as_app('{"role":"staff"}');
select throws_ok($$insert into public.overhead_lines (month, sector, name) values ('2027-01-01', 'bills', 'Mine')$$, '42501', null, 'staff cannot add a category');
select is((select count(*)::int from public.overhead_records), 0, 'staff cannot read records');

select * from finish();
rollback;
