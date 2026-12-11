-- Phase 4: last delivery fee, search_customers, suggestion_hidden and note_suggestions.
begin;
create extension if not exists pgtap with schema extensions;
select plan(14);

insert into public.menu_items (id, name_burmese, name_english, price, category) values
  ('f8000000-0000-0000-0000-000000000001', 'Mohinga-mm', 'Mohinga', 50, 'Rice');
insert into public.customers (id, name, phone, building_info) values
  ('c8000000-0000-0000-0000-000000000001', 'Ma Hla', '0811111111', 'Rich Park B'),
  ('c8000000-0000-0000-0000-000000000002', 'Ko Aung', '0822222222', null);

-- Orders: Ma Hla's deliveries at fees 40 then 55 (latest), a cancelled one at 90; shop notes.
insert into public.orders (id, order_number, order_type, customer_id, delivery_fee, total_amount, notes, pos_order_status, created_at) values
  ('a8000000-0000-0000-0000-000000000001', 'N-1', 'delivery', 'c8000000-0000-0000-0000-000000000001', 40, 40, 'Ring twice', 'completed', now() - interval '3 days'),
  ('a8000000-0000-0000-0000-000000000002', 'N-2', 'delivery', 'c8000000-0000-0000-0000-000000000001', 55, 55, 'Ring twice', 'completed', now() - interval '2 days'),
  ('a8000000-0000-0000-0000-000000000003', 'N-3', 'delivery', 'c8000000-0000-0000-0000-000000000001', 90, 90, null, 'cancelled', now() - interval '1 day'),
  ('a8000000-0000-0000-0000-000000000004', 'N-4', 'dine_in', null, 0, 0, 'Will pick up', 'completed', now() - interval '1 day'),
  ('a8000000-0000-0000-0000-000000000005', 'N-5', 'dine_in', null, 0, 0, 'Will pick up', 'completed', now() - interval '1 day'),
  ('a8000000-0000-0000-0000-000000000006', 'N-6', 'dine_in', null, 0, 0, 'Will pick up', 'completed', now() - interval '1 day'),
  ('a8000000-0000-0000-0000-000000000007', 'N-7', 'dine_in', null, 0, 0, 'Takeaway 12', 'completed', now() - interval '1 day'),
  ('a8000000-0000-0000-0000-000000000008', 'N-8', 'dine_in', null, 0, 0, 'Takeaway 12', 'completed', now() - interval '1 day'),
  ('a8000000-0000-0000-0000-000000000009', 'N-9', 'dine_in', null, 0, 0, 'Takeaway 12', 'completed', now() - interval '1 day'),
  ('a8000000-0000-0000-0000-000000000010', 'N-10', 'dine_in', null, 0, 0, 'Ko Aung', 'completed', now() - interval '1 day'),
  ('a8000000-0000-0000-0000-000000000011', 'N-11', 'dine_in', null, 0, 0, 'Ko Aung', 'completed', now() - interval '1 day'),
  ('a8000000-0000-0000-0000-000000000012', 'N-12', 'dine_in', null, 0, 0, 'Ko Aung', 'completed', now() - interval '1 day'),
  ('a8000000-0000-0000-0000-000000000013', 'N-13', 'dine_in', null, 0, 0, '1234', 'completed', now() - interval '1 day'),
  ('a8000000-0000-0000-0000-000000000014', 'N-14', 'dine_in', null, 0, 0, '1234', 'completed', now() - interval '1 day'),
  ('a8000000-0000-0000-0000-000000000015', 'N-15', 'dine_in', null, 0, 0, '1234', 'completed', now() - interval '1 day');
insert into public.order_lines (order_id, kind, position, menu_item_id, quantity, unit_price, line_total, name_burmese, note)
select o, 'item', 1, 'f8000000-0000-0000-0000-000000000001', 1, 50, 50, 'Mohinga-mm', n
from (values ('a8000000-0000-0000-0000-000000000004'::uuid, 'Extra lime, Takeaway'),
             ('a8000000-0000-0000-0000-000000000005'::uuid, 'Extra lime'),
             ('a8000000-0000-0000-0000-000000000006'::uuid, 'Extra lime, Takeaway'),
             ('a8000000-0000-0000-0000-000000000001'::uuid, 'No fish cake')) v(o, n);

-- ── Last fee
select is((select last_delivery_fee from public.customers where id = 'c8000000-0000-0000-0000-000000000001'), 55.00::numeric(10,2),
  'the last fee is the latest delivery that had one, cancelled ones skipped');
update public.orders set delivery_fee = 60, total_amount = 60 where id = 'a8000000-0000-0000-0000-000000000002';
select is((select last_delivery_fee from public.customers where id = 'c8000000-0000-0000-0000-000000000001'), 60.00::numeric(10,2),
  'changing the fee later updates the customer');

-- ── As a POS device
insert into auth.users (id, email) values ('b8000000-0000-0000-0000-000000000001', 'tab8@device.local'),
  ('b8000000-0000-0000-0000-000000000002', 'menu8@device.local');
insert into public.shop_accounts (id, username, kind, allowed_modules) values
  ('b8000000-0000-0000-0000-000000000001', 'tab8', 'device', '{pos}'),
  ('b8000000-0000-0000-0000-000000000002', 'menu8', 'device', '{menu}');
create function pg_temp.as_user(id uuid, app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', id, 'role', 'authenticated', 'app_metadata', app)::text, true);
$$;
grant execute on function pg_temp.as_user(uuid, jsonb) to authenticated;
set local role authenticated;
select pg_temp.as_user('b8000000-0000-0000-0000-000000000001', '{"role":"device","allowed_modules":["pos"]}');

select is((select last_delivery_fee from public.search_customers('Rich Park', 8)), 60.00::numeric,
  'search_customers matches the building and returns the last fee');

select is((select public.note_suggestions() -> 'general'), '[{"text":"Will pick up","uses":3}]'::jsonb,
  'shop order notes: used 3+ times; Takeaway N, a customer name and numbers are left out');
select is((select public.note_suggestions() -> 'items' -> 'f8000000-0000-0000-0000-000000000001'),
  '[{"text":"Extra lime","uses":3}]'::jsonb,
  'shop item notes: pieces split on ", ", Takeaway left out, used 3+ times');
select is((select public.note_suggestions() ->> 'customer'), null, 'no customer: no customer part');
select is((select public.note_suggestions('c8000000-0000-0000-0000-000000000001') -> 'customer' -> 'general'),
  '[{"text":"Ring twice","uses":2}]'::jsonb, 'a customer''s own order notes count from one use');
select is((select public.note_suggestions('c8000000-0000-0000-0000-000000000001') -> 'customer' -> 'items' -> 'f8000000-0000-0000-0000-000000000001'),
  '[{"text":"No fish cake","uses":1}]'::jsonb, 'a customer''s own notes for a dish');

select throws_ok($$insert into public.suggestion_hidden (kind, text) values ('order_note', 'Will pick up')$$,
  '42501', null, 'POS cannot hide a suggestion');
select is((select count(*)::int from public.suggestion_hidden), 0, 'POS reads the hide list');

-- ── As a menu device: hide a note; it leaves the suggestions
select pg_temp.as_user('b8000000-0000-0000-0000-000000000002', '{"role":"device","allowed_modules":["menu"]}');
select lives_ok($$insert into public.suggestion_hidden (kind, text) values ('order_note', 'Will pick up')$$, 'menu can hide a note');
select throws_ok($$insert into public.suggestion_hidden (kind, text) values ('expense', 'Gas')$$,
  '42501', null, 'only an admin hides an expense name');
select pg_temp.as_user('b8000000-0000-0000-0000-000000000001', '{"role":"device","allowed_modules":["pos"]}');
select is((select public.note_suggestions() -> 'general'), '[]'::jsonb, 'a hidden note is not suggested');

reset role;
set local role anon;
select throws_ok($$select public.note_suggestions()$$, '42501', null, 'anon cannot read suggestions');

select * from finish();
rollback;
