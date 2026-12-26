-- The Order App asks every 10 s if anything changed for this customer (Damian, 2026-12-26).
begin;
create extension if not exists pgtap with schema extensions;
select plan(9);

insert into public.customers (id, name, messenger_psid, updated_at) values
  ('cb000000-0000-0000-0000-000000000001', 'Zz Mark App', 'zz-mark', now() - interval '1 day'),
  ('cb000000-0000-0000-0000-000000000002', 'Zz Mark Old', null, now() - interval '9 days');
insert into public.customer_coupons (customer_id, amount, given_by) values ('cb000000-0000-0000-0000-000000000002', 50, 'test');
insert into public.order_page_links (token, psid, expires_at) values
  ('tokmark0000000000000000000000001', 'zz-mark', now() + interval '1 hour'),
  ('tokmark0000000000000000000000002', 'zz-mark', now() - interval '1 hour'),
  ('tokmark0000000000000000000000003', 'zz-mark-new', now() + interval '1 hour');
create temp table m (k text, v text);
grant all on m to anon;

set local role anon;
insert into m values ('start', public.order_page_mark('tokmark0000000000000000000000001')), ('new', public.order_page_mark('tokmark0000000000000000000000003'));
select is(public.order_page_mark('tokmark0000000000000000000000001'), (select v from m where k = 'start'), 'nothing changed: the same mark');
select matches((select v from m where k = 'start'), '^[0-9a-f]{32}$', 'only a fingerprint, no customer data');
select is(public.order_page_mark('tokmark0000000000000000000000002'), null, 'an expired link gets nothing');
select is(public.order_page_mark('wrong-token'), null, 'a wrong link gets nothing');
select isnt((select v from m where k = 'new'), null, 'a chat with no customer yet has a mark too');
reset role;

insert into public.customer_coupons (id, customer_id, amount, given_by) values ('cc000000-0000-0000-0000-000000000001', 'cb000000-0000-0000-0000-000000000001', 20, 'test');
insert into m values ('coupon', public.order_page_mark('tokmark0000000000000000000000001'));
select isnt((select v from m where k = 'coupon'), (select v from m where k = 'start'), 'a given coupon changes it');

select set_config('request.jwt.claims', '{"sub":"bbbbbbbb-0000-0000-0000-000000000019","role":"authenticated","app_metadata":{"role":"admin"}}', true);
select public.merge_customers('cb000000-0000-0000-0000-000000000001', 'cb000000-0000-0000-0000-000000000002', 'cb000000-0000-0000-0000-000000000001') is not null as merged \gset
select isnt(public.order_page_mark('tokmark0000000000000000000000001'), (select v from m where k = 'coupon'), 'a merge changes it');

update public.customers set messenger_psid = 'zz-mark-new' where id = 'cb000000-0000-0000-0000-000000000001';
select isnt(public.order_page_mark('tokmark0000000000000000000000003'), (select v from m where k = 'new'), 'a chat put on a customer changes it');
select is(public.order_page_mark('tokmark0000000000000000000000001'), (select v from m where k = 'new'), 'a chat taken off its customer is back to none');

select * from finish();
rollback;
