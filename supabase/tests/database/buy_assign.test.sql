-- Who counts an item: given to a person, or to nobody. Admins only.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

insert into public.employees (id, name, phone, salary, is_active) values
  ('ba000000-0000-0000-0000-000000000001', 'Zz A', '1', 1, true), ('ba000000-0000-0000-0000-000000000002', 'Zz Gone', '2', 1, false);
insert into public.buy_items (id, name_my, name_en, name_th, unit, employee_id) values
  ('bb000000-0000-0000-0000-000000000001', 'zz1', 'zz1', 'zz1', 'kg', null), ('bb000000-0000-0000-0000-000000000002', 'zz2', 'zz2', 'zz2', 'kg', 'ba000000-0000-0000-0000-000000000001');
create function pg_temp.who(role text) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', gen_random_uuid(), 'role', 'authenticated', 'app_metadata', jsonb_build_object('role', role))::text, true) $$;
create function pg_temp.owner(n int) returns uuid language sql security definer as $$ select employee_id from public.buy_items where id = ('bb000000-0000-0000-0000-00000000000' || n)::uuid $$;
grant execute on all functions in schema pg_temp to authenticated;

set local role authenticated;
select pg_temp.who('admin');
select lives_ok($$ select public.buy_assign('{"bb000000-0000-0000-0000-000000000001":"ba000000-0000-0000-0000-000000000001","bb000000-0000-0000-0000-000000000002":null}') $$, 'one to a person and one to nobody, together');
select is(pg_temp.owner(1), 'ba000000-0000-0000-0000-000000000001'::uuid, 'given to the person');
select is(pg_temp.owner(2), null, 'given to nobody');
select throws_ok($$ select public.buy_assign('{"bb000000-0000-0000-0000-000000000001":"ba000000-0000-0000-0000-000000000002"}') $$, 'P0001', 'Bad request', 'not to someone who left');
select throws_ok($$ select public.buy_assign('{"bb000000-0000-0000-0000-000000000001":""}') $$, 'P0001', 'Bad request', 'an empty name is not nobody');
select pg_temp.who('staff');
select throws_ok($$ select public.buy_assign('{"bb000000-0000-0000-0000-000000000001":null}') $$, null, null, 'staff can''t');
select is(pg_temp.owner(1), 'ba000000-0000-0000-0000-000000000001'::uuid, 'and nothing changed');
select * from finish();
rollback;
