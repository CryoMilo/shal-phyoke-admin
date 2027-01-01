-- Buying system: counts, what to buy, orders, arrivals, payments, emergency orders and what Telegram is told.
begin;
create extension if not exists pgtap with schema extensions;
select plan(138);

insert into auth.users (id, email) select ('bd000000-0000-0000-0000-00000000000' || n)::uuid, 'b' || n || '@local.test' from unnest(array[1,2,3,9]) n;
insert into public.employees (id, name, phone, salary, is_active) select ('be000000-0000-0000-0000-00000000000' || n)::uuid, 'Zz ' || n, n::text, 1, true from generate_series(1, 4) n;
insert into public.shop_accounts (id, username, kind, employee_id) select ('bd000000-0000-0000-0000-00000000000' || n)::uuid, 'by' || n, 'staff', ('be000000-0000-0000-0000-00000000000' || n)::uuid from generate_series(1, 3) n;
create function pg_temp.who(n int, role text default 'staff') returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', 'bd000000-0000-0000-0000-00000000000' || n, 'role', 'authenticated', 'app_metadata', jsonb_build_object('role', role))::text, true) $$;
create function pg_temp.e(n int) returns uuid language sql as $$ select ('be000000-0000-0000-0000-00000000000' || n)::uuid $$;
create function pg_temp.i(p text) returns uuid language sql security definer as $$ select id from public.buy_items where name_en = p $$;
create function pg_temp.v(p text) returns uuid language sql security definer as $$ select id from public.buy_vendors where name = p and removed_at is null $$;
create function pg_temp.r(p text) returns uuid language sql security definer as $$ select r.id from public.buy_rounds r join public.buy_vendors v on v.id = r.vendor_id where v.name = p order by r.created_at desc limit 1 $$;
create function pg_temp.st(p text) returns text language sql security definer as $$ select state from public.buy_rounds where id = pg_temp.r(p) $$;
create function pg_temp.ln(p_round text, p_item text) returns public.buy_lines language sql security definer as $$ select l from public.buy_lines l where round_id = pg_temp.r(p_round) and item_id = pg_temp.i(p_item) $$;
create function pg_temp.told(p text) returns int language sql security definer as $$
  select count(*)::int from net.http_request_queue where convert_from(body, 'UTF8')::jsonb ->> 'kind' = p $$;
create function pg_temp.said(p text) returns jsonb language sql security definer as $$
  select convert_from(body, 'UTF8')::jsonb -> 'extra' from net.http_request_queue where convert_from(body, 'UTF8')::jsonb ->> 'kind' = p order by id desc limit 1 $$;
create function pg_temp.c(p text, variadic parts text[]) returns jsonb language sql as $$ select jsonb_build_array(jsonb_build_object('item', pg_temp.i(p), 'parts', to_jsonb(parts))) $$;
create function pg_temp.bought(p_round text) returns jsonb language sql security definer as $$
  select jsonb_agg(jsonb_build_object('item', item_id, 'qty', need, 'bought', true)) from public.buy_lines where round_id = pg_temp.r(p_round) $$;
create function pg_temp.sounds() returns int language sql security definer as $$ select count(*)::int from realtime.messages where topic = 'shop-sound-alerts' and payload ->> 'sound' = 'stock_check' $$;
create function pg_temp.vendor_sounds() returns text language sql security definer as $$ select string_agg(payload ->> 'sound', ',') from realtime.messages where topic = 'shop-sound-alerts' and payload ->> 'sound' <> 'stock_check' $$;
create function pg_temp.today() returns date language sql as $$ select (now() at time zone 'Asia/Bangkok')::date $$;
create function pg_temp.back(p text, h int) returns void language sql security definer as $$ update public.buy_rounds set arrives_at = now() - make_interval(hours => h) where id = pg_temp.r(p) $$;
create function pg_temp.checker(p text) returns text language sql security definer as $$ select e.name from public.buy_rounds r join public.employees e on e.id = r.checker where r.id = pg_temp.r(p) $$;
create function pg_temp.turns() returns text language sql security definer as $$ select string_agg(name, ',' order by turn nulls first, place) from public.buy_checker_turns() $$;
create function pg_temp.tick() returns void language sql security definer as $$ select public.buy_tick(now()) $$;
create function pg_temp.off(n int, d date) returns void language sql security definer as $$ insert into public.employee_absences (employee_id, absence_date, points, status) values (pg_temp.e(n), d, 1, 'approved') $$;
create function pg_temp.back_in(n int) returns void language sql security definer as $$ delete from public.employee_absences where employee_id = pg_temp.e(n) $$;
-- One more delivery for today, after the others are checked, and who checks it.
create function pg_temp.delivery(p_name text) returns text language plpgsql security definer as $$
declare v uuid; r uuid;
begin
  update public.buy_rounds set state = 'arrived' where state = 'ordered';
  insert into public.buy_vendors (name) values (p_name) returning id into v;
  insert into public.buy_rounds (vendor_id, order_on, state, ordered_at, arrives_at) values (v, pg_temp.today(), 'ordered', now(), now()) returning id into r;
  insert into public.buy_lines (round_id, item_id, person, order_qty) values (r, pg_temp.i('oil'), pg_temp.e(2), 1);
  perform public.buy_here(r);
  return pg_temp.checker(p_name);
end $$;
grant execute on all functions in schema pg_temp to authenticated;

delete from vault.secrets where name in ('project_url', 'telegram_secret');
select vault.create_secret('http://functions.test', 'project_url'), vault.create_secret('x', 'telegram_secret');
delete from net.http_request_queue;
delete from public.buy_rounds;
delete from public.buy_items;
delete from public.employee_absences where absence_date >= pg_temp.today();
delete from realtime.messages where topic = 'shop-sound-alerts';
update public.buy_vendors set days = '{}';
insert into public.buy_items (name_my, name_en, name_th, unit, buy_unit, pack_size, kind, target, usual_qty, parts, emergency, employee_id, vendor_id, position) values
  ('က', 'leg', 'th', 'ကီလို', null, 1, 'num', 15, 1, '{raw,done}', false, pg_temp.e(1), pg_temp.v('Veg'), 1),
  ('ခ', 'egg', 'th', 'လုံး', 'ကတ်', 30, 'num', 150, 1, null, true, pg_temp.e(1), pg_temp.v('Veg'), 2),
  ('ဂ', 'oil', 'th', 'ဘူး', null, 1, 'steps', 2, 1, null, true, pg_temp.e(2), pg_temp.v('Veg'), 3),
  ('ဃ', 'salt', 'th', 'ထုပ်', null, 1, 'words', 0, 3, null, true, pg_temp.e(3), pg_temp.v('Veg'), 4),
  ('င', 'noodle', 'th', 'ထုပ်', null, 1, 'num', 10, 1, null, false, pg_temp.e(1), pg_temp.v('Rice noodles'), 5);

-- ── What to buy ──
select is(public.buy_need(pg_temp.i('leg'), 5, '5'), 10, 'kept 15, 5 left: 10');
select is(public.buy_need(pg_temp.i('egg'), 0, '0'), 5, 'whole packs: 150 eggs are 5 trays');
select is(public.buy_need(pg_temp.i('egg'), 121, '121'), 1, 'one egg short of a tray is still a tray');
select is(public.buy_need(pg_temp.i('oil'), 0.5, '1/2'), 2, 'a half counts as a half');
select is(public.buy_need(pg_temp.i('leg'), 99, '99'), 0, 'more than enough: nothing');
select is(public.buy_need(pg_temp.i('salt'), 0, 'low'), 3, 'low: the usual amount');
select is(public.buy_need(pg_temp.i('salt'), 0, 'have'), 0, 'still some: nothing');

-- ── Counting ──
set local role authenticated;
select pg_temp.who(9, 'admin');
select lives_ok($$select public.buy_start(pg_temp.v('Veg'))$$, 'the Veg count starts');
select is(pg_temp.told('buy_count'), 1, 'the staff group is told');
select throws_ok($$select public.buy_order(pg_temp.r('Veg'), pg_temp.bought('Veg'), now())$$, 'P0001', 'Not everyone has counted', 'no order before everyone counted');
select pg_temp.who(1);
select is((select string_agg(l ->> 'en', ',') from jsonb_array_elements(public.buy_mine() #> '{rounds,0,lines}') l), 'leg,egg', 'I see only my own items');
select throws_ok($$select public.buy_board()$$, '42501', null, 'the board is for admins');
select throws_ok($$select public.buy_save_count(pg_temp.r('Veg'), pg_temp.c('oil', '1'))$$, '42501', null, 'not someone else''s item');
select throws_ok($$select public.buy_save_count(pg_temp.r('Veg'), pg_temp.c('leg', '5'))$$, 'P0001', 'Bad request', 'both parts are needed');
select throws_ok($$select public.buy_save_count(pg_temp.r('Veg'), pg_temp.c('egg', 'abc'))$$, 'P0001', 'Bad request', 'letters are refused');
select throws_ok($$select public.buy_save_count(pg_temp.r('Veg'), pg_temp.c('egg', '-1'))$$, 'P0001', 'Bad request', 'below zero is refused');
select throws_ok($$select public.buy_save_count(pg_temp.r('Veg'), '[]')$$, 'P0001', 'Bad request', 'an empty count is refused');
select throws_ok($$select public.buy_save_count(pg_temp.r('Veg'), pg_temp.c('egg', '0') || pg_temp.c('oil', '1'))$$, '42501', null, 'one wrong item refuses all');
select is((pg_temp.ln('Veg', 'egg')).counted_at, null, 'and saves none');
select lives_ok($$select public.buy_save_count(pg_temp.r('Veg'), pg_temp.c('leg', '4', '1') || pg_temp.c('egg', '0'))$$, 'I save mine');
select is((pg_temp.ln('Veg', 'leg')).need, 10, 'raw and prepared are added up');
select is(pg_temp.st('Veg'), 'counting', 'still waiting for the others');
select pg_temp.who(2);
select lives_ok($$select public.buy_save_count(pg_temp.r('Veg'), pg_temp.c('oil', '2+'))$$, 'two or more');
select is((pg_temp.ln('Veg', 'oil')).need, 0, 'is enough');
select is(pg_temp.told('buy_ready'), 0, 'Mint waits');
select pg_temp.who(9, 'admin');
select lives_ok($$select public.buy_save_count(pg_temp.r('Veg'), pg_temp.c('salt', 'out'))$$, 'an admin may count for someone');
select is(pg_temp.st('Veg'), 'ready', 'the last count makes it ready');
select is(pg_temp.told('buy_ready'), 1, 'Mint says so once');
select is((pg_temp.said('buy_ready') ->> 'items')::int, 3, 'with how many to buy');
select pg_temp.who(1);
select lives_ok($$select public.buy_save_count(pg_temp.r('Veg'), pg_temp.c('egg', '90'))$$, 'a count can be corrected');
select is((pg_temp.ln('Veg', 'egg')).need, 2, 'and changes what to buy');
select is(pg_temp.told('buy_ready'), 1, 'without telling again');
create function pg_temp.bl(p text, k text) returns text language sql as $$ select l ->> k from jsonb_array_elements(public.buy_board() -> 'rounds') r, jsonb_array_elements(r -> 'lines') l where r ->> 'vendor' = 'Veg' and l ->> 'en' = p $$;
create function pg_temp.lows() returns text language sql as $$ select string_agg(i.name_en, ',' order by i.position) from jsonb_array_elements(public.buy_board() -> 'low') x join public.buy_items i on i.id::text = x ->> 'item' $$;
select pg_temp.who(2);
select lives_ok($$select public.buy_save_count(pg_temp.r('Veg'), jsonb_set(pg_temp.c('oil', '2+'), '{0,buy}', 'true'))$$, 'enough left, but buy it for sure');
select is((pg_temp.ln('Veg', 'oil')).need, 1, 'at least one');
select is(public.buy_mine() #>> '{rounds,0,lines,0,buy}', 'true', 'my list remembers it');
select is(public.buy_mine() #>> '{items,0,left_parts,0}', '2+', 'my items show the last count');
select pg_temp.who(9, 'admin');
select is(concat(pg_temp.bl('oil', 'buy_name'), pg_temp.bl('oil', 'low')), 'Zz 2false', 'the admin sees who said so, and that it is not low');
select is(concat(pg_temp.bl('leg', 'low'), pg_temp.bl('egg', 'low'), pg_temp.bl('salt', 'low')), 'truetruetrue', 'below what is kept, or out: low');
select is(pg_temp.lows(), 'leg,egg,salt', 'and in the item list');
select pg_temp.who(2);
select public.buy_save_count(pg_temp.r('Veg'), pg_temp.c('oil', '2+'));
select is(concat((pg_temp.ln('Veg', 'oil')).need, (pg_temp.ln('Veg', 'oil')).buy_name), '0', 'taken off again');
select pg_temp.who(1);

-- ── Ordering ──
select throws_ok($$select public.buy_order(pg_temp.r('Veg'), pg_temp.bought('Veg'), now())$$, '42501', null, 'staff cannot order');
select pg_temp.who(9, 'admin');
select throws_ok($$select public.buy_order(pg_temp.r('Veg'), pg_temp.bought('Veg'), null)$$, 'P0001', 'Bad request', 'an arrival time is needed');
select throws_ok($$select public.buy_order(pg_temp.r('Veg'), '[]', now())$$, 'P0001', 'Nothing to order', 'an empty order is refused');
select lives_ok($$select public.buy_order(pg_temp.r('Veg'), (select jsonb_agg(case when x ->> 'item' = pg_temp.i('salt')::text then x || '{"bought":false}' else x end) from jsonb_array_elements(pg_temp.bought('Veg')) x), now() + interval '2 days')$$, 'ordered, but no salt to be had');
select throws_ok($$select public.buy_order(pg_temp.r('Veg'), pg_temp.bought('Veg'), now())$$, 'P0001', 'Already ordered', 'not twice');
select pg_temp.who(1);
select throws_ok($$select public.buy_save_count(pg_temp.r('Veg'), pg_temp.c('egg', '1'))$$, 'P0001', 'Already ordered', 'no counting after the order');
reset role;
select is(public.buy_need(pg_temp.i('leg'), 0, '0'), 5, 'what is on the way is taken off');
select pg_temp.back('Veg', 25);
select is(public.buy_need(pg_temp.i('leg'), 0, '0'), 15, 'but not a day after it was due');

-- ── Arrivals ──
update public.buy_rounds set arrives_at = now() + interval '2 days' where id = pg_temp.r('Veg');
set local role authenticated;
select pg_temp.who(1);
select throws_ok($$select public.buy_set_checkers(array[pg_temp.e(1)])$$, '42501', null, 'staff cannot choose who checks');
select pg_temp.who(9, 'admin');
select lives_ok($$select public.buy_set_checkers(array[pg_temp.e(2), pg_temp.e(3)])$$, 'the admin chooses who takes turns');
select is(pg_temp.turns(), 'Zz 2,Zz 3', 'the first one chosen starts');
select pg_temp.back('Veg', 3);
select pg_temp.tick();
select is(pg_temp.checker('Veg'), null, 'due, or even late: nobody is picked by itself');
select is(pg_temp.vendor_sounds(), null, 'and nothing plays');
select is(public.buy_board() ->> 'next_checker', 'Zz 2', 'the admin sees who it would be');
select pg_temp.who(1);
select is(jsonb_array_length(public.buy_mine() -> 'arrivals'), 0, 'nobody has it to check');
select is((select concat(x ->> 'vendor', x ->> 'round' = pg_temp.r('Veg')::text, x ->> 'arrives_at' is not null) from jsonb_array_elements(public.buy_mine() -> 'on_way') x), 'Vegtt', 'every staff member sees it is on the way');
select is((select string_agg(concat(l ->> 'my', l ->> 'ordered', l ->> 'unit'), ',') from jsonb_array_elements(public.buy_mine() #> '{on_way,0,lines}') l), 'က10ကီလို,ခ2ကတ်', 'and what was ordered, not what could not be had');
select throws_ok($$select public.buy_here(pg_temp.r('Veg'))$$, '42501', null, 'staff cannot say it is here');
select pg_temp.who(9, 'admin');
select lives_ok($$update public.buy_vendors set sound = 'veg' where id = pg_temp.v('Veg')$$, 'an admin chooses the vendor''s sound');
select throws_ok($$update public.buy_vendors set sound = 'Not a key!' where id = pg_temp.v('Veg')$$, '23514', null, 'only a sound name');
select lives_ok($$select public.buy_here(pg_temp.r('Veg'))$$, 'the admin says it is here');
select is(pg_temp.vendor_sounds(), 'veg', 'its own sound plays');
select is(pg_temp.checker('Veg'), 'Zz 2', 'and one person has it');
select throws_ok($$select public.buy_here(pg_temp.r('Veg'))$$, 'P0001', 'Already here', 'two admins tapping: once');
select is(pg_temp.vendor_sounds(), 'veg', 'and one sound');
select is((select concat(r ->> 'here_at' is not null, r ->> 'sound') from jsonb_array_elements(public.buy_board() -> 'rounds') r where r ->> 'vendor' = 'Veg'), 'tveg', 'the board has when, and what to play again');
select is((select concat(r ? 'count_by', r ->> 'ready_at' is not null, r ->> 'ordered_at' is not null) from jsonb_array_elements(public.buy_board() -> 'rounds') r where r ->> 'vendor' = 'Veg'), 'ttt', 'and when each step was done');
select is(public.buy_board() -> 'counts' -> pg_temp.i('egg')::text, (select l.left_parts from public.buy_lines l where l.item_id = pg_temp.i('egg') and l.counted_at is not null order by l.counted_at desc limit 1), 'and what the last count of each item said');
select is(pg_temp.turns(), 'Zz 3,Zz 2', 'the other one is next');
select pg_temp.tick();
select is(pg_temp.checker('Veg'), 'Zz 2', 'and it stays with them');
select pg_temp.who(1);
select is(jsonb_array_length(public.buy_mine() -> 'arrivals') + jsonb_array_length(public.buy_mine() -> 'help') + jsonb_array_length(public.buy_mine() -> 'on_way'), 0, 'the others have nothing to check, also not their own items');
select throws_ok($$select public.buy_save_arrival(pg_temp.r('Veg'), jsonb_build_array(jsonb_build_object('item', pg_temp.i('egg'), 'came', 2)))$$, '42501', null, 'nor can they');
select throws_ok($$select public.buy_volunteer(pg_temp.r('Veg'), pg_temp.e(2))$$, 'P0001', 'Someone already did these', 'no volunteering for an arrival');
select pg_temp.who(2);
select is((select string_agg(concat(l ->> 'from_name', ' ', l ->> 'my', l ->> 'ordered'), ',') from jsonb_array_elements(public.buy_mine() #> '{arrivals,0,lines}') l), 'Zz 1 က10,Zz 1 ခ2', 'the checker sees everything, with whose it is');
select lives_ok($$select public.buy_save_arrival(pg_temp.r('Veg'), jsonb_build_array(jsonb_build_object('item', pg_temp.i('leg'), 'came', 8)))$$, 'one is checked');
select pg_temp.who(9, 'admin');
select is(pg_temp.lows(), 'egg,salt', 'what arrived is not low any more');
select throws_ok($$select public.buy_pay(pg_temp.r('Veg'), 100, 'paid')$$, 'P0001', 'Check what arrived first', 'no paying before the check');
select pg_temp.who(2);
select lives_ok($$select public.buy_save_arrival(pg_temp.r('Veg'), jsonb_build_array(jsonb_build_object('item', pg_temp.i('egg'), 'came', 0)))$$, 'the other did not come');
select is(pg_temp.st('Veg'), 'arrived', 'everything is checked');
select is(pg_temp.told('buy_missing'), 1, 'Mint reports once');
select is((select string_agg(concat(l ->> 'name', l ->> 'ordered', '>', l ->> 'came'), ',') from jsonb_array_elements(pg_temp.said('buy_missing') -> 'lines') l), 'က10>8,ခ2>0', 'both the short and the missing one');

-- ── Paying ──
select throws_ok($$select public.buy_pay(pg_temp.r('Veg'), 100, 'paid')$$, '42501', null, 'staff cannot pay');
select pg_temp.who(9, 'admin');
select throws_ok($$select public.buy_pay(pg_temp.r('Veg'), 0, 'paid')$$, 'P0001', 'Type the amount', 'an amount is needed');
select throws_ok($$select public.buy_pay(pg_temp.r('Veg'), 100, 'later')$$, 'P0001', 'Choose a due date', 'later needs a date');
create function pg_temp.p(p_item text, p_price text) returns jsonb language sql as $$ select jsonb_build_object(pg_temp.i(p_item), p_price) $$;
create function pg_temp.price(p_item text) returns numeric language sql security definer as $$ select price from public.buy_items where id = pg_temp.i(p_item) $$;
select throws_ok($$select public.buy_pay(pg_temp.r('Veg'), 123.5, 'paid', null, pg_temp.p('leg', 'abc'))$$, 'P0001', 'Bad request', 'a price is a number');
select throws_ok($$select public.buy_pay(pg_temp.r('Veg'), 123.5, 'paid', null, pg_temp.p('leg', '0'))$$, 'P0001', 'Bad request', 'and not zero');
select throws_ok($$select public.buy_pay(pg_temp.r('Veg'), 123.5, 'paid', null, pg_temp.p('leg', null))$$, 'P0001', 'Bad request', 'nor empty');
select throws_ok($$select public.buy_pay(pg_temp.r('Veg'), 123.5, 'paid', null, pg_temp.p('leg', '15') || pg_temp.p('noodle', '5'))$$, 'P0001', 'Bad request', 'only items on this order');
select is(concat(pg_temp.price('leg'), pg_temp.st('Veg')), 'arrived', 'one wrong price saves nothing');
select throws_ok($$update public.buy_items set price = 0 where id = pg_temp.i('egg')$$, '23514', null, 'an item never costs zero');
select lives_ok($$update public.buy_items set price = 90 where id = pg_temp.i('egg')$$, 'an admin types a price');
select is(pg_temp.bl('egg', 'price'), '90.00', 'the order knows it');
select lives_ok($$select public.buy_pay(pg_temp.r('Veg'), 123.5, 'paid', null, pg_temp.p('leg', '15.25'))$$, 'paid, with a new price from the bill');
select is(pg_temp.price('leg'), 15.25, 'the item has the new price');
select lives_ok($$update public.buy_items set price = 20 where id = pg_temp.i('leg')$$, 'it changes again later');
select is((pg_temp.ln('Veg', 'leg')).price, 15.25, 'the old order keeps what it cost');
select is((pg_temp.ln('Veg', 'egg')).price, null, 'what never came has none');
select pg_temp.who(1);
select is(public.buy_mine()::text ~ 'price', false, 'staff never see a price');
select pg_temp.who(9, 'admin');
select throws_ok($$select public.buy_pay(pg_temp.r('Veg'), 123.5, 'paid')$$, 'P0001', 'Already paid', 'not twice');
reset role;
select results_eq($$select l.name, l.sector, l.month, r.amount::numeric, r.paid_date, r.due_date from public.overhead_records r join public.overhead_lines l on l.id = r.line_id where r.id = (select record_id from public.buy_rounds where id = pg_temp.r('Veg'))$$,
  $$select 'Vegetables', 'groceries', date_trunc('month', pg_temp.today())::date, 123.5, pg_temp.today(), null::date$$, 'one record under Groceries, Vegetables, today');

-- Missed last time, and a due date in another month, with a category that month does not have.
set local role authenticated;
select pg_temp.who(9, 'admin');
select public.buy_start(pg_temp.v('Veg'));
select is((select string_agg(l ->> 'en', ',') from jsonb_array_elements(public.buy_board() -> 'rounds') r, jsonb_array_elements(r -> 'lines') l where (l ->> 'missed')::boolean), 'leg,egg,salt', 'missed last time: short, missing and not bought');
select throws_ok($$select public.buy_delete_vendor(pg_temp.v('Veg'))$$, 'P0001', 'Finish its open order first', 'a vendor with an open order stays');
select public.buy_start(pg_temp.v('Rice noodles'));
select public.buy_save_count(pg_temp.r('Rice noodles'), pg_temp.c('noodle', '4'));
select public.buy_order(pg_temp.r('Rice noodles'), pg_temp.bought('Rice noodles'), now());
select public.buy_save_arrival(pg_temp.r('Rice noodles'), jsonb_build_array(jsonb_build_object('item', pg_temp.i('noodle'), 'came', 6)));
select is(pg_temp.told('buy_missing'), 1, 'everything came: Mint says nothing');
select lives_ok($$select public.buy_pay(pg_temp.r('Rice noodles'), 50, 'later', '2031-02-03')$$, 'pay later');
reset role;
select results_eq($$select l.name, l.month, r.paid_date, r.due_date from public.overhead_records r join public.overhead_lines l on l.id = r.line_id where r.id = (select record_id from public.buy_rounds where id = pg_temp.r('Rice noodles'))$$,
  $$values ('Rice noodles', '2031-02-01'::date, null::date, '2031-02-03'::date)$$, 'unpaid, in the month it is due, in a new category');
set local role authenticated;
select pg_temp.who(9, 'admin');
select is(public.buy_delete_vendor(pg_temp.v('Rice noodles')), 1, 'deleting says how many items need a new vendor');
select is((select vendor_id from public.buy_items where name_en = 'noodle'), null, 'the item stays');
select throws_ok($$select public.buy_delete_vendor(pg_temp.v('Emergency'))$$, 'P0001', 'Bad request', 'Emergency stays');

-- ── Emergency ──
reset role;
delete from net.http_request_queue;
delete from realtime.messages where topic = 'shop-sound-alerts';
set local role authenticated;
select pg_temp.who(1);
select throws_ok($$select public.buy_emergency_add(array[pg_temp.i('leg')])$$, 'P0001', 'Bad request', 'only items marked for it');
select lives_ok($$select public.buy_emergency_add(array[pg_temp.i('oil')])$$, 'oil ran out');
select is(pg_temp.told('buy_emergency_open'), 1, 'the staff group is told');
select is(pg_temp.sounds(), 1, 'and the speaker plays');
select is((select string_agg(concat(p ->> 'name', '=', p ->> 'answer', '/', p ->> 'by_name'), ',') from jsonb_array_elements(public.buy_emergency() -> 'people') p), 'Zz 1=added/Zz 1,Zz 2=added/Zz 1,Zz 3=/', 'answers for me and for whoever counts oil');
reset role;
insert into public.buy_items (name_my, name_en, name_th, unit, employee_id) values ('စ', 'bag', 'th', 'pack', pg_temp.e(4));
set local role authenticated;
select is(jsonb_array_length(public.buy_emergency() -> 'people'), 3, 'someone with no emergency item is not asked');
select pg_temp.who(3);
select is((public.buy_mine() #>> '{emergency,open}')::boolean, true, 'the third is still asked');
select pg_temp.who(2);
select lives_ok($$select public.buy_emergency_pass(array[pg_temp.e(3)])$$, 'someone passes for them');
select is(pg_temp.st('Emergency'), 'ready', 'everyone answered');
select is(pg_temp.told('buy_emergency'), 1, 'Mint sends the list');
select pg_temp.who(3);
select lives_ok($$select public.buy_emergency_add(array[pg_temp.i('salt')])$$, 'one more after all');
select is(jsonb_array_length(pg_temp.said('buy_emergency') -> 'lines'), 2, 'Mint sends the new list');
select is(pg_temp.told('buy_emergency'), 2, 'once');
select lives_ok($$select public.buy_emergency_qty(pg_temp.i('salt'), 0)$$, 'zero takes it off');
select throws_ok($$select public.buy_emergency_qty(pg_temp.i('oil'), 0)$$, 'P0001', 'Keep at least one item', 'the last one stays');
select pg_temp.who(9, 'admin');
select public.buy_order(pg_temp.r('Emergency'), pg_temp.bought('Emergency'), now());
select lives_ok($$select public.buy_emergency_add(array[pg_temp.i('egg')])$$, 'after the order a new one starts');
reset role;
select is((select count(*)::int from public.buy_rounds r join public.buy_vendors v on v.id = r.vendor_id where v.emergency), 2, 'as its own order');
-- The admin added egg, which is person 1's. 2 passes; 3 is off from now on: the minute job settles it.
set local role authenticated;
select pg_temp.who(2);
select public.buy_emergency_pass(array[pg_temp.e(2)]);
reset role;
select is(pg_temp.st('Emergency'), 'counting', 'waiting for the third');
insert into public.employee_absences (employee_id, absence_date, points, status) values (pg_temp.e(3), pg_temp.today(), 1, 'approved');
select public.buy_tick(now());
select is(pg_temp.st('Emergency'), 'ready', 'nobody waits for someone who is off');

-- ── Whose turn it is to check ──
delete from public.buy_rounds;
select pg_temp.back_in(3);
set local role authenticated;
select pg_temp.who(9, 'admin');
select public.buy_set_checkers(array[pg_temp.e(1), pg_temp.e(2), pg_temp.e(3)]);
select is(concat_ws(',', pg_temp.delivery('Zz A'), pg_temp.delivery('Zz B'), pg_temp.delivery('Zz C'), pg_temp.delivery('Zz D')), 'Zz 1,Zz 2,Zz 3,Zz 1', 'the turn moves on with every delivery');
select pg_temp.off(2, pg_temp.today());
select is(pg_temp.delivery('Zz E'), 'Zz 3', 'someone off is passed over');
select pg_temp.back_in(2);
select is(concat_ws(',', pg_temp.delivery('Zz F'), pg_temp.delivery('Zz G')), 'Zz 2,Zz 1', 'and comes first when back');
-- Off after being picked: the delivery moves on, and the turn was not used.
select is(pg_temp.delivery('Zz H'), 'Zz 3', 'three again');
select pg_temp.off(3, pg_temp.today());
select pg_temp.tick();
select is(pg_temp.checker('Zz H'), 'Zz 2', 'someone else takes over');
select pg_temp.back_in(3);
select is(pg_temp.delivery('Zz I'), 'Zz 3', 'whose turn comes on the very next delivery');
select public.buy_set_checkers(array[pg_temp.e(1)]);
select is(pg_temp.checker('Zz I'), 'Zz 1', 'taken off the list: an open delivery moves to who is on it');
select is((select r ->> 'checker' from jsonb_array_elements(public.buy_board() -> 'rounds') r where r ->> 'vendor' = 'Zz I'), 'Zz 1', 'admins see who checks');
select pg_temp.off(1, pg_temp.today());
select is(pg_temp.delivery('Zz J'), null, 'nobody here: nobody is picked');
select lives_ok($$select public.buy_save_arrival(pg_temp.r('Zz J'), jsonb_build_array(jsonb_build_object('item', pg_temp.i('oil'), 'came', 1)))$$, 'so the admin checks it');
select throws_ok($$select public.buy_set_checkers(array[gen_random_uuid()])$$, 'P0001', 'Bad request', 'only people who work here');
reset role;
select * from finish();
rollback;
