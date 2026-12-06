-- Phase 3 stage 2: until stage 3 removes direct writes, a device writing orders directly
-- (old pages) can't set who created an order. Security review finding on stage2_order_lines.
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

insert into auth.users (id, email) values
  ('b4000000-0000-0000-0000-000000000001', 'tab4@device.local'),
  ('b4000000-0000-0000-0000-000000000002', 'other@device.local');
insert into public.shop_accounts (id, username, kind, allowed_modules) values
  ('b4000000-0000-0000-0000-000000000001', 'tab4', 'device', '{pos}');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b4000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"device","allowed_modules":["pos"]}}', true);
insert into public.orders (id, order_number, created_by, created_by_name)
values ('a4000000-0000-0000-0000-000000000001', 'x', 'b4000000-0000-0000-0000-000000000002', 'Someone Else');
reset role;
select results_eq($$select created_by::text, created_by_name from public.orders where id = 'a4000000-0000-0000-0000-000000000001'$$,
  $$values ('b4000000-0000-0000-0000-000000000001', 'tab4')$$, 'direct insert: attribution comes from the sign-in');

set local role authenticated;
select set_config('request.jwt.claims', '{"sub":"b4000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"device","allowed_modules":["pos"]}}', true);
update public.orders set created_by = 'b4000000-0000-0000-0000-000000000002', created_by_name = 'Someone Else'
where id = 'a4000000-0000-0000-0000-000000000001';
reset role;
select results_eq($$select created_by::text, created_by_name from public.orders where id = 'a4000000-0000-0000-0000-000000000001'$$,
  $$values ('b4000000-0000-0000-0000-000000000001', 'tab4')$$, 'direct update cannot change attribution');

update public.orders set created_by_name = 'Fixed by admin' where id = 'a4000000-0000-0000-0000-000000000001';
select is((select created_by_name from public.orders where id = 'a4000000-0000-0000-0000-000000000001'),
  'Fixed by admin', 'the database owner (functions, migrations) can still set it');

select * from finish();
rollback;
