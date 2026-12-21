-- Admin cancel on the order page: a cancelled draft, the typed reason, and it never blocks the next order.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select has_column('public', 'bot_orders', 'cancel_by', 'who started the cancel');
select has_column('public', 'bot_orders', 'cancel_text', 'the reply waiting for Yes / No');
select has_column('public', 'bot_orders', 'cancel_reason', 'the confirmed reason');
insert into public.bot_orders (id, psid, source, status, items) values
  ('fc000000-0000-0000-0000-000000000001', 'psid-cancel-1', 'page', 'cancelled', '[]');
select is((select status from public.bot_orders where id = 'fc000000-0000-0000-0000-000000000001'), 'cancelled', 'cancelled is a draft status');
select lives_ok($$insert into public.bot_orders (psid, source, status, items) values ('psid-cancel-1', 'page', 'collecting', '[]')$$,
  'a cancelled draft does not block the next one');

select lives_ok($$insert into public.bot_events (psid, kind) values ('psid-cancel-1', 'cancelled')$$, 'a cancel is logged');

select * from finish();
rollback;
