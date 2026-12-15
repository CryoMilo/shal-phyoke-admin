-- Order status link: Ready, the link token, the customer's read, proof photos, ride links, the live topic.
begin;
create extension if not exists pgtap with schema extensions;
select plan(39);

insert into public.menu_items (id, name_burmese, name_english, price, category) values
  ('f8000000-0000-0000-0000-00000000000a', 'A-mm', 'A', 50, 'Rice');
insert into auth.users (id, email) values
  ('b8000000-0000-0000-0000-000000000001', 'tab8@device.local'),
  ('b8000000-0000-0000-0000-000000000003', 'menu8@device.local');
insert into public.shop_accounts (id, username, kind, allowed_modules) values
  ('b8000000-0000-0000-0000-000000000001', 'tab8', 'device', '{pos}'),
  ('b8000000-0000-0000-0000-000000000003', 'menu8', 'device', '{menu}');

create function pg_temp.pos() returns void language sql as $$
  select set_config('request.jwt.claims', '{"sub":"b8000000-0000-0000-0000-000000000001","role":"authenticated","app_metadata":{"role":"device","allowed_modules":["pos"]}}', true);
$$;
create function pg_temp.menu() returns void language sql as $$
  select set_config('request.jwt.claims', '{"sub":"b8000000-0000-0000-0000-000000000003","role":"authenticated","app_metadata":{"role":"device","allowed_modules":["menu"]}}', true);
$$;
create function pg_temp.new_order(req text, typ text) returns uuid language sql as $$
  select (public.create_order(jsonb_build_object('client_request_id', req, 'order_type', typ, 'table_number', 3,
    'customer', jsonb_build_object('name', 'Ko Aung', 'delivery_address', 'Soi 24'),
    'lines', jsonb_build_array(jsonb_build_object('menu_item_id', 'f8000000-0000-0000-0000-00000000000a', 'quantity', 2))))).id
$$;
grant execute on all functions in schema pg_temp to anon, authenticated;

set local role authenticated;
select pg_temp.pos();
create temp table ids as select
  pg_temp.new_order('c8000000-0000-0000-0000-000000000001', 'takeaway') as take,
  pg_temp.new_order('c8000000-0000-0000-0000-000000000002', 'delivery') as deliv,
  pg_temp.new_order('c8000000-0000-0000-0000-000000000003', 'dine_in') as dine,
  pg_temp.new_order('c8000000-0000-0000-0000-000000000004', 'takeaway') as gone,
  pg_temp.new_order('c8000000-0000-0000-0000-000000000005', 'delivery') as deliv2;
grant select on ids to anon;
create temp table tok as select public.order_link((select take from ids)) as take, public.order_link((select deliv from ids)) as deliv,
  public.order_link((select gone from ids)) as gone;
grant select on tok to anon;

-- the link
select is(length((select take from tok)), 32, 'link token is 32 characters');
select is(public.order_link((select take from ids)), (select take from tok), 'copying again gives the same link');
select throws_like($$select public.order_link((select dine from ids))$$, 'only takeaway and delivery%', 'dine-in has no link');
select pg_temp.menu();
select throws_like($$select public.order_link((select take from ids))$$, 'not allowed', 'a menu account cannot make links');
select pg_temp.pos();

-- Ready
select throws_like($$select public.mark_ready((select dine from ids))$$, 'not a takeaway or delivery order', 'Ready is for takeaway and delivery');
select is((public.mark_ready((select take from ids))).pos_order_status::text, 'ready', 'takeaway: cooking → ready');
reset role;
select isnt((select ready_at from public.orders where id = (select take from ids)), null, 'ready_at is recorded');
set local role authenticated;
select pg_temp.pos();

-- delivery: Ready (a rider the customer sends collects it), out, and undo back step by step
select is((public.mark_ready((select deliv2 from ids))).pos_order_status::text, 'ready', 'delivery: cooking → ready');
select is((public.set_out_for_delivery((select deliv2 from ids))).pos_order_status::text, 'out_for_delivery', 'a ready delivery goes out');
select results_eq($$select pos_order_status::text, ready_at is not null, out_for_delivery_at is null from public.undo_order_status((select deliv2 from ids))$$,
  $$values ('ready', true, true)$$, 'undo out for delivery: back to ready, keeping when it was ready');
select results_eq($$select pos_order_status::text, ready_at is null from public.undo_order_status((select deliv2 from ids))$$,
  $$values ('pending', true)$$, 'undo ready: back to cooking');
select throws_like($$select public.undo_order_status((select deliv2 from ids))$$, 'nothing to undo%', 'a cooking order has nothing to undo');

-- Delivered: staff mark it once the rider is out; the name is the caller's, never sent by the client
select throws_like($$select public.mark_delivered((select deliv2 from ids))$$, 'not out for delivery%', 'Delivered only once it is out');
select throws_like($$select public.mark_delivered((select take from ids))$$, 'not a delivery order', 'takeaway has no Delivered');
select is((public.set_out_for_delivery((select deliv2 from ids))).pos_order_status::text, 'out_for_delivery', 'out again');
select results_eq($$select delivered_at is not null, delivered_by_name from public.mark_delivered((select deliv2 from ids))$$,
  $$values (true, 'tab8')$$, 'Delivered records when and who');
select throws_like($$select public.mark_delivered((select deliv2 from ids))$$, 'already delivered', 'Delivered only once');
select results_eq($$select pos_order_status::text, delivered_at is null, delivered_by_name is null from public.undo_order_status((select deliv2 from ids))$$,
  $$values ('out_for_delivery', true, true)$$, 'undo Delivered: back to out for delivery');
select public.mark_delivered((select deliv2 from ids));
create temp table tok2 as select public.order_link((select deliv2 from ids)) as t;
select isnt(public.get_order_status((select t from tok2)) ->> 'delivered_at', null, 'the customer page is told when it was delivered');

-- proof and ride link
select throws_like($$select public.set_order_proof((select deliv from ids), 'elsewhere/x.jpg')$$, 'proof photo must be%', 'proof outside the order folder refused');
select is((public.set_order_proof((select deliv from ids), (select deliv from ids)::text || '/p.jpg')).proof_path,
  (select deliv from ids)::text || '/p.jpg', 'proof photo path saved');
select throws_like($$select public.set_order_proof((select take from ids), null)$$, 'not a delivery order', 'takeaway has no proof photo');
select throws_like($$select public.set_ride_link((select deliv from ids), 'javascript:alert(1)', 79)$$, 'ride link must be%', 'non-https ride link refused');
select is((public.set_ride_link((select deliv from ids), ' https://express.grab.com/t/1 ', 79)).ride_link, 'https://express.grab.com/t/1', 'ride link saved trimmed');

-- the customer's read, as anon
set local role anon;
select set_config('request.jwt.claims', '{"role":"anon"}', true);
select throws_like($$select count(*) from public.order_links$$, 'permission denied%', 'anon cannot read links directly');
select is(public.get_order_status('x'), null, 'a malformed token gives nothing');
select is(public.get_order_status(repeat('a', 32)), null, 'an unknown token gives nothing');
select results_eq($$select s ->> 'state', s ->> 'status', s ->> 'order_type', jsonb_array_length(s -> 'lines')
  from public.get_order_status((select deliv from tok)) s$$,
  $$values ('open', 'pending', 'delivery', 1)$$, 'a delivery link shows the open order and its lines');
select ok(not (public.get_order_status((select deliv from tok)) ?| array['notes', 'customer_name', 'customer_phone']),
  'staff notes, name and phone stay off the link');
select ok((public.get_order_status((select deliv from tok)) -> 'kitchen') is not null, 'while cooking, the kitchen queue comes along');
select ok((public.get_order_status((select take from tok)) -> 'kitchen') = 'null'::jsonb, 'once ready, no kitchen queue');

-- closing
reset role;
update public.orders set payment_status = 'paid', payment_method = 'cash' where id = (select take from ids);
set local role authenticated;
select pg_temp.pos();
select is((public.complete_order((select take from ids))).pos_order_status::text, 'completed', 'a ready order can be completed');
select public.cancel_order((select gone from ids));
reset role;
set local role anon;
select is(public.get_order_status((select take from tok)) ->> 'status', 'completed', 'just completed: the link still shows it');
select is(public.get_order_status((select gone from tok)), '{"state": "expired"}'::jsonb, 'a cancelled or refunded order''s link expires at once');
reset role;
update public.orders set closed_at = now() - interval '119 minutes' where id = (select take from ids);
set local role anon;
select is(public.get_order_status((select take from tok)) ->> 'state', 'open', 'just under 2 hours after completion the link still works');
reset role;
update public.orders set closed_at = now() - interval '121 minutes' where id = (select take from ids);
set local role anon;
select is(public.get_order_status((select take from tok)) ->> 'state', 'expired', '2 hours after completion the link has expired');


-- leftover photos: every file in a closed order's folder is due, whatever proof_path says
reset role;
insert into storage.objects (bucket_id, name) values
  ('order-proofs', (select take from ids)::text || '/left.jpg'),
  ('order-proofs', (select deliv from ids)::text || '/open.jpg');
select results_eq($$select name from public.due_proof_files() where order_id in (select take from ids union select deliv from ids)$$,
  $$select (select take from ids)::text || '/left.jpg'$$, 'a closed order''s leftover photo is due; an open order''s is not');
insert into storage.objects (bucket_id, name) values ('order-proofs', repeat('-', 36) || '/odd.jpg'), ('order-proofs', 'nofolder.jpg');
select lives_ok($$select * from public.due_proof_files()$$, 'odd file names cannot break the purge');
set local role authenticated;
select pg_temp.pos();
select throws_like($$select * from public.due_proof_files()$$, 'permission denied%', 'staff cannot list due photos');

select * from finish();
rollback;
