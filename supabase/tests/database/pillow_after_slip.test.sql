-- Pillow after the slip: Take over, a draft following a paid one, expired half orders (2026-12-21).
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

select has_column('public', 'bot_orders', 'taken_by', 'an admin can take a chat over');
select has_column('public', 'bot_orders', 'follows', 'a draft can ride with a paid one');
select has_column('public', 'bot_orders', 'address_check', 'Pillow remembers the address answer');

insert into public.bot_orders (id, psid, status) values ('7d000000-0000-0000-0000-000000000001', 'PSID-S', 'slip_wait');
select lives_ok($$ insert into public.bot_orders (psid, status, follows) values ('PSID-S', 'collecting', '7d000000-0000-0000-0000-000000000001') $$,
  'a new draft can start while a paid one waits for Paid');
select throws_ok($$ insert into public.bot_orders (psid, status) values ('PSID-S', 'collecting') $$, '23505', null,
  'still one draft being built per chat');
select lives_ok($$ update public.bot_orders set status = 'expired' where psid = 'PSID-S' and status = 'collecting' $$, 'a half order can expire');
select lives_ok($$ insert into public.bot_orders (psid, status) values ('PSID-S', 'collecting') $$, 'an expired draft leaves room for a new one');

select * from finish();
rollback;
