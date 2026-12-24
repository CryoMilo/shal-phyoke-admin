-- Pillow setup: payment ways, KPay drafts, admin-only QR uploads.
begin;
create extension if not exists pgtap with schema extensions;
select plan(7);

create function pg_temp.as_app(app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000003', 'role', 'authenticated', 'email', 'boss@example.test',
    'user_metadata', jsonb_build_object('full_name', 'Boss'), 'app_metadata', app)::text, true);
$$;
grant execute on all functions in schema pg_temp to authenticated;

select has_table('public', 'payment_ways', 'payment ways are stored');
select lives_ok($$ insert into public.bot_orders (psid, pay, pay_way) values ('PSID-K', 'kpay', 'account') $$, 'a draft can pay by KPay and name the way');

insert into public.payment_ways (method, kind, bank, name, number, is_default) values ('promptpay', 'qr', null, null, null, true);
select throws_ok($$ insert into public.payment_ways (method, kind, name, number, is_default) values ('promptpay', 'account', 'Shop', '123', true) $$,
  '23505', null, 'one default per method');
select throws_ok($$ insert into public.payment_ways (method, kind) values ('truemoney', 'account') $$,
  '23514', null, 'TrueMoney has no bank account way');

-- Staff: can't see or change payment ways.
set local role authenticated;
select pg_temp.as_app('{"role": "staff"}');
select is((select count(*)::int from public.payment_ways), 0, 'staff do not see payment ways');

-- Admin: sees ways, uploads a QR.
select pg_temp.as_app('{"role": "admin"}');
select is((select count(*)::int from public.payment_ways), 1, 'admins see payment ways');
select lives_ok($$ insert into storage.objects (bucket_id, name) values ('pillow', 'qr/promptpay-1.jpg') $$, 'an admin uploads a QR');

reset role;

select * from finish();
rollback;
