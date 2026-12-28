-- The Order App asks if anything changed for this customer (Damian, 2026-12-26) or their order (2026-12-28).
begin;
create extension if not exists pgtap with schema extensions;
select plan(17);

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
select matches((select v from m where k = 'start'), '^[0-9a-f]{32}[.][0-9a-f]{32}$', 'only a fingerprint, no customer data');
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

-- The second half follows the order; the first stays, so the menu is not read again.
insert into m values ('before', public.order_page_mark('tokmark0000000000000000000000003'));
insert into public.bot_orders (id, psid, source, status, items) values ('cd000000-0000-0000-0000-000000000001', 'zz-mark-new', 'page', 'approval_wait', '[]');
insert into m values ('asked', public.order_page_mark('tokmark0000000000000000000000003'));
select isnt(split_part((select v from m where k = 'asked'), '.', 2), split_part((select v from m where k = 'before'), '.', 2), 'a new order changes the order half');
select is(split_part((select v from m where k = 'asked'), '.', 1), split_part((select v from m where k = 'before'), '.', 1), 'and not the customer half');
update public.bot_orders set status = 'pay_wait' where id = 'cd000000-0000-0000-0000-000000000001';
insert into m values ('approved', public.order_page_mark('tokmark0000000000000000000000003'));
select isnt((select v from m where k = 'approved'), (select v from m where k = 'asked'), 'an approval changes it');
select is(public.order_page_mark('tokmark0000000000000000000000001'), (select v from m where k = 'new'), 'another customer''s mark stays');

-- The signal: one empty message for each live link of that customer, on a channel that does not name the link.
create temp table sent as select topic, event, private, payload from realtime.messages
  where topic = 'order:' || encode(sha256(convert_to('tokmark0000000000000000000000003', 'UTF8')), 'hex');
select is((select count(*)::int from sent), 2, 'the request and the approval were each signalled');
select ok((select bool_and(event = 'changed' and not private and payload - 'id' = '{}') from sent), 'the signal says nothing but "changed"');
select is((select count(*)::int from realtime.messages where topic like '%tokmark%'), 0, 'no channel carries a link token');
select is((select count(*)::int from realtime.messages where topic in ('order:' || encode(sha256(convert_to('tokmark0000000000000000000000001', 'UTF8')), 'hex'),
  'order:' || encode(sha256(convert_to('tokmark0000000000000000000000002', 'UTF8')), 'hex'))), 0, 'nobody else is signalled');

select * from finish();
rollback;
