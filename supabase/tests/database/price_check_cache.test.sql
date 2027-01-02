-- A cart's food price is worked out once, and again only when the cart or a dish in it changes.
begin;
create extension if not exists pgtap with schema extensions;
select plan(25);

-- Counts trial orders. A sequence keeps its count when the trial order is rolled back.
create sequence public.zz_trials;
create function public.zz_trial() returns trigger language plpgsql as $$ begin perform nextval('public.zz_trials'); return new; end $$;
create trigger zz_trial before insert on public.orders for each row execute function public.zz_trial();
select nextval('public.zz_trials');
create function pg_temp.trials() returns int language sql volatile as $$ select last_value::int - 1 from public.zz_trials $$;
create function pg_temp.q(l jsonb, more jsonb default '{}') returns jsonb language sql volatile as $$ select public.quote_lines(jsonb_build_object('lines', l) || more) $$;

insert into public.menu_items (id, name_burmese, name_english, price, category, is_combo) values
  ('fe000000-0000-0000-0000-000000000001', 'က', 'Zz Rice', 50, 'Noodles', false),
  ('fe000000-0000-0000-0000-000000000002', 'ခ', 'Zz Egg', 10, 'Extra', false),
  ('fe000000-0000-0000-0000-000000000003', 'ဂ', 'Zz Set', 100, 'Noodles', true),
  ('fe000000-0000-0000-0000-000000000004', 'ဃ', 'Zz Other', 70, 'Noodles', false);
insert into public.menu_item_extras (menu_item_id, extra_item_id, additional_price) values
  ('fe000000-0000-0000-0000-000000000001', 'fe000000-0000-0000-0000-000000000002', 10);
insert into public.combo_steps (id, combo_id, label, position, min_pick, max_pick) values
  ('fe100000-0000-0000-0000-000000000001', 'fe000000-0000-0000-0000-000000000003', 'Zz pick', 1, 1, 1);
insert into public.combo_step_options (step_id, menu_item_id, position, quantity, extra_price, is_default) values
  ('fe100000-0000-0000-0000-000000000001', 'fe000000-0000-0000-0000-000000000001', 1, 1, 0, true);
create temp table cart as select '[{"menu_item_id":"fe000000-0000-0000-0000-000000000001","quantity":2,"extras":[{"menu_item_id":"fe000000-0000-0000-0000-000000000002","quantity":1}]}]'::jsonb as rice,
  '[{"menu_item_id":"fe000000-0000-0000-0000-000000000003","quantity":1}]'::jsonb as combo;

create temp table first as select pg_temp.q(rice) as a from cart;
select is((select (a ->> 'total')::numeric from first), 120::numeric, 'the first check works the price out');
select is(pg_temp.trials(), 1, 'with one trial order');
select is((select pg_temp.q(rice) from cart), (select a from first), 'the next check gives the same answer');
select is(pg_temp.trials(), 1, 'without a trial order');
select is((select (pg_temp.q(rice, '{"delivery_fee":30,"discount_amount":20}') ->> 'total')::numeric from cart), 130::numeric, 'fee and discount are added live');
select is(pg_temp.trials(), 1, 'also without a trial order');

select is((select (pg_temp.q(jsonb_set(rice, '{0,quantity}', '3')) ->> 'total')::numeric from cart), 180::numeric, 'another quantity is another price');
select is((select pg_temp.q(jsonb_set(rice, '{0,note}', '"no chili"')) -> 'lines' -> 0 ->> 'note' from cart), 'no chili', 'a new note shows');
select is(pg_temp.trials(), 3, 'each changed cart is worked out once');

update public.menu_items set price = 75 where id = 'fe000000-0000-0000-0000-000000000004';
select is((select (pg_temp.q(rice) ->> 'total')::numeric from cart), 120::numeric, 'another dish''s price changes nothing here');
select is(pg_temp.trials(), 3, 'and needs no new check');
update public.menu_items set price = 60 where id = 'fe000000-0000-0000-0000-000000000001';
select is((select (pg_temp.q(rice) ->> 'total')::numeric from cart), 140::numeric, 'a dish''s new price counts at once');
update public.menu_item_extras set additional_price = 15 where extra_item_id = 'fe000000-0000-0000-0000-000000000002';
select is((select (pg_temp.q(rice) ->> 'total')::numeric from cart), 150::numeric, 'an extra''s new price counts at once');
update public.menu_items set name_english = 'Zz New name' where id = 'fe000000-0000-0000-0000-000000000001';
select is((select pg_temp.q(rice) -> 'lines' -> 0 ->> 'name_english' from cart), 'Zz New name', 'so does a new name');

select is((select (pg_temp.q(combo) ->> 'total')::numeric from cart), 100::numeric, 'a set with its default pick');
update public.combo_step_options set extra_price = 25 where step_id = 'fe100000-0000-0000-0000-000000000001';
select is((select (pg_temp.q(combo) ->> 'total')::numeric from cart), 125::numeric, 'a set option''s new price counts at once');
update public.combo_steps set min_pick = 0 where id = 'fe100000-0000-0000-0000-000000000001';
delete from public.combo_step_options where step_id = 'fe100000-0000-0000-0000-000000000001';
select is((select (pg_temp.q(combo) ->> 'total')::numeric from cart), 100::numeric, 'and so does a removed option');

select lives_ok($$ select pg_temp.q(rice, '{"approved":true}') from cart $$, 'an approved cart is checked');
update public.menu_items set is_active = false where id = 'fe000000-0000-0000-0000-000000000001';
select throws_like($$ select pg_temp.q(rice) from cart $$, '%not available%', 'a dish switched off is refused at once');
select throws_like($$ select pg_temp.q(rice) from cart $$, '%not available%', 'and stays refused: errors are not remembered');
select is((select (pg_temp.q(rice, '{"approved":true}') ->> 'total')::numeric from cart), 150::numeric, 'but an approved cart keeps its price');
select throws_like($$ select public.quote_lines('{}') $$, '%at least one line%', 'an empty cart gives the same error as before');

select ok(not has_table_privilege('anon', 'public.quote_cache', 'select') and not has_table_privilege('authenticated', 'public.quote_cache', 'select,insert,update,delete'), 'nobody can read or change remembered prices');
select ok(not has_function_privilege('anon', 'public.quote_key(jsonb, boolean)', 'execute') and not has_function_privilege('authenticated', 'public.quote_key(jsonb, boolean)', 'execute'), 'or call the fingerprint');
select is((select count(*)::int from public.orders where order_number like 'quote%'), 0, 'no trial order is left behind');

select * from finish();
rollback;
