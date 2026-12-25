-- Counted and cooked-again items (design 2026-12-25): states, answers, food kept only at Approve, the speaker.
begin;
create extension if not exists pgtap with schema extensions;
select plan(50);
insert into auth.users (id, email) values ('bbbbbbbb-0000-0000-0000-000000000003', 'stock@shop.test');

insert into public.menu_items (id, name_burmese, name_english, price, category, requires_stock_check) values
  ('f8000000-0000-0000-0000-000000000001', 'ကြက်ပေါင်ကြော်', 'Drumstick', 30, 'Snack', false),
  ('f8000000-0000-0000-0000-000000000002', 'Giant', 'Giant', 69, 'Snack', false),
  ('f8000000-0000-0000-0000-000000000003', 'ကြက်ဥ', 'Egg', 10, 'Snack', true);
insert into public.shared_items (id, name_burmese, counted, refill) values
  ('58000000-0000-0000-0000-000000000001', 'ကြက်ပေါင်', false, true),
  ('58000000-0000-0000-0000-000000000002', 'Giant ကြက်', true, false);
insert into public.menu_item_shared_items (menu_item_id, shared_item_id) values
  ('f8000000-0000-0000-0000-000000000001', '58000000-0000-0000-0000-000000000001'),
  ('f8000000-0000-0000-0000-000000000002', '58000000-0000-0000-0000-000000000002');
insert into public.bot_orders (id, psid, source, status, fulfilment, items, pay, messenger_name) values
  ('d8000000-0000-0000-0000-000000000001', 'psid-st-1', 'page', 'approval_wait', 'pickup', '[{"menu_item_id":"f8000000-0000-0000-0000-000000000001","name":"x","quantity":3,"price":30}]', 'promptpay', 'Stock One'),
  ('d8000000-0000-0000-0000-000000000002', 'psid-st-2', 'page', 'approval_wait', 'pickup', '[{"menu_item_id":"f8000000-0000-0000-0000-000000000001","name":"x","quantity":3,"price":30}]', 'promptpay', 'Stock Two');

create function pg_temp.drum() returns uuid language sql as $$ select '58000000-0000-0000-0000-000000000001'::uuid $$;
create function pg_temp.giant() returns uuid language sql as $$ select '58000000-0000-0000-0000-000000000002'::uuid $$;
create function pg_temp.st(p uuid default pg_temp.drum(), p_draft uuid default null) returns text language sql as $$ select state from public.stock_left(p_draft) where source_id = p $$;
create function pg_temp.lf(p uuid default pg_temp.drum(), p_draft uuid default null) returns int language sql as $$ select "left" from public.stock_left(p_draft) where source_id = p $$;
create function pg_temp.d(n int) returns uuid language sql as $$ select ('d8000000-0000-0000-0000-00000000000' || n)::uuid $$;
create function pg_temp.need(n int) returns jsonb language sql as $$ select jsonb_build_array(jsonb_build_object('kind', 'shared', 'source_id', pg_temp.drum(), 'qty', n)) $$;
create function pg_temp.buy(n int) returns uuid language sql as $$
  select (public.create_order(jsonb_build_object('order_type', 'takeaway', 'client_request_id', gen_random_uuid(), 'customer', jsonb_build_object('name', 'Stock Test'),
    'lines', jsonb_build_array(jsonb_build_object('menu_item_id', 'f8000000-0000-0000-0000-000000000001', 'quantity', n))))).id $$;
create function pg_temp.as_app(app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bbbbbbbb-0000-0000-0000-000000000003', 'role', 'authenticated', 'app_metadata', app)::text, true) $$;
select pg_temp.as_app('{"role":"admin"}');

select is_empty($$ select 1 from public.stock_sources('f8000000-0000-0000-0000-000000000001') $$, 'an uncounted item has no sources');
select is((select kind from public.stock_sources('f8000000-0000-0000-0000-000000000003')), 'dish', 'a ticked dish with no shared item still counts itself');
update public.shared_items set counted = true where id = pg_temp.drum();
select is((select source_id from public.stock_sources('f8000000-0000-0000-0000-000000000001')), pg_temp.drum(), 'counted: it is a source');

-- States.
select is(public.stock_answer(pg_temp.drum(), 'count', 5), true, 'the first count of the day');
select is(pg_temp.st(), 'ok', '5 left: ok');
select is(public.stock_answer(pg_temp.drum(), 'cook', 15), false, 'cooking is no answer while some are left');
select is(public.stock_answer(pg_temp.drum(), 'count', 9), false, 'a second count is too late');
select is(public.stock_answer(pg_temp.drum(), 'set', 1), true, 'Menu management always works');
select pg_temp.buy(1);
select is(pg_temp.st(), 'out', '0 left and cooked again: ran out');
select is((select sounded from public.shared_items where id = pg_temp.drum()), 1, 'the speaker plays at 0');
select throws_ok($$ select public.stock_answer(pg_temp.drum(), 'cook', 7) $$, 'P0001', null, 'only the preset times');
select is(public.stock_answer(pg_temp.drum(), 'cook', 15), true, 'cooking, ready in 15');
select is(pg_temp.st(), 'cooking', 'cooking');
select is((select asked_at from public.shared_items where id = pg_temp.drum()), null, 'the question is closed');
select is(public.stock_answer(pg_temp.drum(), 'cook', 30), false, 'the first answer wins');
select is((select cook_until from public.shared_items where id = pg_temp.drum()), now() + interval '15 minutes', 'and keeps its time');
select public.stock_answer(pg_temp.drum(), 'more', null);
select public.stock_answer(pg_temp.drum(), 'more', null);
select is((select cook_until from public.shared_items where id = pg_temp.drum()), now() + interval '25 minutes', '+5 twice');

-- Overdue: still cooking, asked again; +5 counts from now. (One transaction has one now(): move the times back.)
update public.shared_items set cook_at = now() - interval '20 minutes', cook_until = now() - interval '2 minutes' where id = pg_temp.drum();
update public.stock_moves set at = now() - interval '30 minutes';
select public.stock_tick();
select is(pg_temp.st(), 'cooking', 'overdue: still cooking');
select is((select sounded from public.shared_items where id = pg_temp.drum()), 1, 'the speaker asks for the count');
select public.stock_tick();
select is((select sounded from public.shared_items where id = pg_temp.drum()), 1, 'not twice in a minute');
update public.shared_items set asked_at = now() - interval '1 minute' where id = pg_temp.drum();
select public.stock_tick();
update public.shared_items set asked_at = now() - interval '2 minutes' where id = pg_temp.drum();
select public.stock_tick();
update public.shared_items set asked_at = now() - interval '9 minutes' where id = pg_temp.drum();
select public.stock_tick();
select is((select sounded from public.shared_items where id = pg_temp.drum()), 3, 'once a minute, 3 in all');
select public.stock_answer(pg_temp.drum(), 'more', null);
select is((select cook_until from public.shared_items where id = pg_temp.drum()), now() + interval '5 minutes', 'overdue +5: from now');

-- Ordered while it cooks: comes off the new count.
select pg_temp.buy(2);
select is(public.hold_stock(pg_temp.d(1), pg_temp.need(3), 35), '[]'::jsonb, 'a cooking item is kept without a check');
select is((select kept from public.stock_left(null) where source_id = pg_temp.drum()), 3, 'kept for app orders');
select is(public.stock_answer(pg_temp.drum(), 'count', 25), true, 'the batch is counted');
select is(pg_temp.lf(), 20, '25 − 2 sold − 3 kept');
select is(pg_temp.st(), 'ok', 'selling again');
select is((select cook_at from public.shared_items where id = pg_temp.drum()), null, 'cooking is over');

-- Approve: the first gets it, the second is told what is left, and nothing is kept.
select public.release_holds(pg_temp.d(1));
select public.stock_answer(pg_temp.drum(), 'set', 4);
delete from public.stock_moves;
select is(public.hold_stock(pg_temp.d(1), pg_temp.need(3), 35), '[]'::jsonb, 'enough: kept');
select is(public.hold_stock(pg_temp.d(1), pg_temp.need(3), 35), '[]'::jsonb, 'the same order again is fine');
select is(public.hold_stock(pg_temp.d(2), pg_temp.need(3), 35),
  jsonb_build_array(jsonb_build_object('kind', 'shared', 'source_id', pg_temp.drum(), 'name', 'ကြက်ပေါင်', 'need', 3, 'left', 1)), 'the second is short');
select is((select count(*)::int from public.stock_holds where draft_id = pg_temp.d(2)), 0, 'and nothing is kept for it');
select is(pg_temp.lf(pg_temp.drum(), pg_temp.d(1)), 4, 'the holder still sees its own');

-- Kept from the old batch, paid while the new one cooks: not taken from the new batch.
select public.stock_answer(pg_temp.drum(), 'set', 3);
select is(pg_temp.st(), 'out', 'all kept for an app order: ran out');
update public.stock_holds set created_at = now() - interval '10 minutes';
select public.stock_answer(pg_temp.drum(), 'cook', 10);
select set_config('request.jwt.claims', '', true);
select public.bot_place_order(pg_temp.d(1));
select public.stock_answer(pg_temp.drum(), 'count', 10);
select is(pg_temp.lf(), 10, 'an order approved before the cooking does not come off the new batch');

-- The same, paid only after the new batch was counted; a later count of the whole shelf has that food in it.
select public.stock_answer(pg_temp.drum(), 'set', 3);
delete from public.stock_moves;
select public.hold_stock(pg_temp.d(2), pg_temp.need(3), 35);
update public.stock_holds set created_at = now() - interval '10 minutes';
select public.stock_answer(pg_temp.drum(), 'cook', 10);
select is((select kept from public.stock_left(null) where source_id = pg_temp.drum()), 0, 'food kept from the old batch is not ordered from the new one');
select public.stock_answer(pg_temp.drum(), 'count', 10);
select is(pg_temp.lf(), 10, 'and does not come off its count');
savepoint shelf;
select public.stock_answer(pg_temp.drum(), 'set', 12);
select is(pg_temp.lf(), 9, 'a count of the whole shelf has it in: 12 − 3');
rollback to shelf;
select public.bot_place_order(pg_temp.d(2));
select is(pg_temp.lf(), 10, 'nor when it is paid after the count');

-- No more today, and an item that is not cooked again.
select public.stock_answer(pg_temp.drum(), 'set', 0);
select is(public.stock_answer(pg_temp.drum(), 'done', null), true, 'no more today');
select is(pg_temp.st(), 'done', 'done for the day');
select public.stock_answer(pg_temp.giant(), 'count', 0);
select is(pg_temp.st(pg_temp.giant()), 'done', 'not cooked again: done at 0');
select is((select asked_at from public.shared_items where id = pg_temp.giant()), null, 'and nobody is asked');

-- Who may.
select pg_temp.as_app('{"role":"staff"}');
set local role authenticated;
select lives_ok($$ select public.set_stock('shared', '58000000-0000-0000-0000-000000000002', 6) $$, 'staff can set stock');
select throws_ok($$ select public.stock_answer('58000000-0000-0000-0000-000000000002', 'set', 6) $$, '42501', null, 'answers go through Pillow only');
select pg_temp.as_app('{"role":"device","allowed_modules":["pos"]}');
select throws_ok($$ select public.set_stock('shared', '58000000-0000-0000-0000-000000000002', 6) $$, '42501', null, 'a device cannot');
reset role;
select set_config('request.jwt.claims', '', true);

update public.shared_items set counted = false where id = pg_temp.giant();
select is((select stock_count from public.shared_items where id = pg_temp.giant()), null, 'switching the count off clears it');
select public.stock_answer(pg_temp.drum(), 'set', 0);
select public.stock_answer(pg_temp.drum(), 'cook', 60);
do $$ begin execute (select command from cron.job where jobname = 'activate-menu-items-daily'); end $$;
select is((select count(*)::int from public.stock_left(null)), 0, 'the 07:00 job clears counts');
select is((select count(*)::int from public.shared_items where cook_at is not null or cook_until is not null or no_more or asked_at is not null), 0, 'and cooking');
select is((select count(*)::int from cron.job where jobname = 'stock-tick' and schedule = '* * * * *'), 1, 'the speaker job runs each minute');
select * from finish();
rollback;
