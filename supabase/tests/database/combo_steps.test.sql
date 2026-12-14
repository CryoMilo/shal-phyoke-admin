-- Phase 4: combos as steps (phase4-combos-design.md) — tables, backfill shape, saving, ordering, ticket.
begin;
create extension if not exists pgtap with schema extensions;
select plan(27);

-- ── Fixtures (as postgres): SET A = Mohinga (fixed), Tea (fixed), Snack: Dough (default) | Samosa | Pe kyaw (+10, ×2)
insert into public.menu_items (id, name_burmese, name_english, price, category) values
  ('f7000000-0000-0000-0000-000000000001', 'Mohinga-mm', 'Mohinga', 50, 'Rice'),
  ('f7000000-0000-0000-0000-000000000002', 'Tea-mm', 'Tea', 20, 'Rice'),
  ('f7000000-0000-0000-0000-000000000003', 'Dough-mm', 'Dough', 10, 'Rice'),
  ('f7000000-0000-0000-0000-000000000004', 'Samosa-mm', 'Samosa', 10, 'Rice'),
  ('f7000000-0000-0000-0000-000000000005', 'Pe-mm', 'Pe kyaw', 10, 'Rice'),
  ('f7000000-0000-0000-0000-000000000006', 'Other-mm', 'Other', 10, 'Rice');
insert into public.menu_items (id, name_burmese, name_english, price, category, is_combo) values
  ('f7000000-0000-0000-0000-0000000000c1', 'SET A', 'SET A', 99, 'Rice', true),
  ('f7000000-0000-0000-0000-0000000000c2', 'SET B', 'SET B', 89, 'Rice', true);
insert into public.combo_steps (id, combo_id, label, min_pick, max_pick, position) values
  ('57000000-0000-0000-0000-000000000001', 'f7000000-0000-0000-0000-0000000000c1', 'Mohinga', 1, 1, 1),
  ('57000000-0000-0000-0000-000000000002', 'f7000000-0000-0000-0000-0000000000c1', 'Tea', 1, 1, 2),
  ('57000000-0000-0000-0000-000000000003', 'f7000000-0000-0000-0000-0000000000c1', 'Snack', 1, 1, 3);
insert into public.combo_step_options (step_id, menu_item_id, extra_price, quantity, is_default, position) values
  ('57000000-0000-0000-0000-000000000001', 'f7000000-0000-0000-0000-000000000001', 0, 1, false, 1),
  ('57000000-0000-0000-0000-000000000002', 'f7000000-0000-0000-0000-000000000002', 0, 1, false, 1),
  ('57000000-0000-0000-0000-000000000003', 'f7000000-0000-0000-0000-000000000003', 0, 1, true, 1),
  ('57000000-0000-0000-0000-000000000003', 'f7000000-0000-0000-0000-000000000004', 0, 1, false, 2),
  ('57000000-0000-0000-0000-000000000003', 'f7000000-0000-0000-0000-000000000005', 10, 2, false, 3);

insert into auth.users (id, email) values
  ('b7000000-0000-0000-0000-000000000001', 'tab7@device.local'),
  ('b7000000-0000-0000-0000-000000000002', 'menu7@device.local');
insert into public.shop_accounts (id, username, kind, allowed_modules) values
  ('b7000000-0000-0000-0000-000000000001', 'tab7', 'device', '{pos}'),
  ('b7000000-0000-0000-0000-000000000002', 'menu7', 'device', '{menu}');
create function pg_temp.as_user(id uuid, app jsonb) returns void language sql as $$
  select set_config('request.jwt.claims', jsonb_build_object('sub', id, 'role', 'authenticated', 'app_metadata', app)::text, true);
$$;
grant execute on function pg_temp.as_user(uuid, jsonb) to authenticated, anon;
create function pg_temp.order_with(lines jsonb, req text) returns uuid language sql as $$
  select (public.create_order(jsonb_build_object('client_request_id', req, 'order_type', 'dine_in', 'table_number', 1,
                                                  'lines', lines))).id
$$;
grant execute on function pg_temp.order_with(jsonb, text) to authenticated;

-- ── Tables and rules
select has_table('public', 'combo_steps', 'combo_steps exists');
select hasnt_table('public', 'combo_members', 'combo_members is gone');
select throws_ok($$insert into public.combo_step_options (step_id, menu_item_id, position)
  values ('57000000-0000-0000-0000-000000000001', 'f7000000-0000-0000-0000-0000000000c2', 2)$$,
  '23514', null, 'a combo cannot be an option');
select throws_ok($$insert into public.combo_steps (combo_id, label, min_pick, max_pick, position)
  values ('f7000000-0000-0000-0000-0000000000c1', 'Bad', 2, 1, 9)$$,
  '23514', null, 'min_pick cannot be above max_pick');

-- ── Shop accounts read steps; only menu writes them
set local role authenticated;
select pg_temp.as_user('b7000000-0000-0000-0000-000000000001', '{"role":"device","allowed_modules":["pos"]}');
select is((select count(*)::int from public.combo_steps where combo_id = 'f7000000-0000-0000-0000-0000000000c1'), 3, 'POS reads the steps');
select throws_ok($$select public.save_combo_steps('f7000000-0000-0000-0000-0000000000c2',
  '[{"label":"x","min_pick":1,"max_pick":1,"options":[{"menu_item_id":"f7000000-0000-0000-0000-000000000006"}]}]')$$,
  '42501', null, 'POS cannot save steps');

-- ── save_combo_steps (menu device)
select pg_temp.as_user('b7000000-0000-0000-0000-000000000002', '{"role":"device","allowed_modules":["menu"]}');
select lives_ok($$select public.save_combo_steps('f7000000-0000-0000-0000-0000000000c2', '[
  {"label":"Tea","min_pick":1,"max_pick":1,"options":[{"menu_item_id":"f7000000-0000-0000-0000-000000000002","is_default":true}]},
  {"label":"Snack","min_pick":1,"max_pick":1,"options":[{"menu_item_id":"f7000000-0000-0000-0000-000000000003","is_default":true},
                                                       {"menu_item_id":"f7000000-0000-0000-0000-000000000004"}]}]')$$,
  'menu saves new steps');
create temp table b_steps as select id, label from public.combo_steps where combo_id = 'f7000000-0000-0000-0000-0000000000c2';
select lives_ok(format($$select public.save_combo_steps('f7000000-0000-0000-0000-0000000000c2', '[
  {"id":"%s","label":"Snack","min_pick":1,"max_pick":2,"options":[{"menu_item_id":"f7000000-0000-0000-0000-000000000003"},
                                                                    {"menu_item_id":"f7000000-0000-0000-0000-000000000004","extra_price":5}]}]')$$,
  (select id from b_steps where label = 'Snack')), 'menu reorders, edits and drops steps');
select results_eq($$select id, label, position::int, max_pick::int from public.combo_steps where combo_id = 'f7000000-0000-0000-0000-0000000000c2'$$,
  $$select id, 'Snack'::text, 1, 2 from b_steps where label = 'Snack'$$, 'a kept step keeps its id; a dropped step is gone');
select throws_ok($$select public.save_combo_steps('f7000000-0000-0000-0000-0000000000c2',
  '[{"label":"Snack","min_pick":1,"max_pick":3,"options":[{"menu_item_id":"f7000000-0000-0000-0000-000000000003"}]}]')$$,
  'P0001', 'Snack picks more than it offers', 'a step cannot pick more than it offers');
select throws_ok($$select public.save_combo_steps('f7000000-0000-0000-0000-0000000000c2', '[]')$$,
  'P0001', 'Add at least one step', 'a combo needs a step');

-- ── Ordering (POS device)
select pg_temp.as_user('b7000000-0000-0000-0000-000000000001', '{"role":"device","allowed_modules":["pos"]}');
create temp table o_def as select pg_temp.order_with('[{"menu_item_id":"f7000000-0000-0000-0000-0000000000c1","quantity":1}]', 'c7000000-0000-0000-0000-000000000001') id;
select results_eq($$select l.name_english, l.combo_step_id::text from public.order_lines l where l.order_id = (select id from o_def) and l.kind = 'combo_member' order by l.position$$,
  $$values ('Mohinga'::text, '57000000-0000-0000-0000-000000000001'::text), ('Tea', '57000000-0000-0000-0000-000000000002'), ('Dough', '57000000-0000-0000-0000-000000000003')$$,
  'no choices: the default picks, each with its step');

create temp table o_pick as select pg_temp.order_with('[{"menu_item_id":"f7000000-0000-0000-0000-0000000000c1","quantity":2,"choices":[
  {"step_id":"57000000-0000-0000-0000-000000000001","menu_item_id":"f7000000-0000-0000-0000-000000000001","note":"no onion"},
  {"step_id":"57000000-0000-0000-0000-000000000002","menu_item_id":"f7000000-0000-0000-0000-000000000002"},
  {"step_id":"57000000-0000-0000-0000-000000000003","menu_item_id":"f7000000-0000-0000-0000-000000000005"}]}]', 'c7000000-0000-0000-0000-000000000002') id;
select results_eq($$select l.name_english, l.quantity, l.unit_price, l.line_total, l.note from public.order_lines l
    where l.order_id = (select id from o_pick) and l.kind = 'combo_member' order by l.position$$,
  $$values ('Mohinga'::text, 1, 0.00, 0.00, 'no onion'::text), ('Tea', 1, 0.00, 0.00, null), ('Pe kyaw', 2, 10.00, 20.00, null)$$,
  'picked dishes, their notes, counts and charges (charge × combo quantity)');
select is((select subtotal from public.orders where id = (select id from o_pick)), 218.00, '2 × (99 + 10)');

select throws_ok($$select pg_temp.order_with('[{"menu_item_id":"f7000000-0000-0000-0000-0000000000c1","quantity":1,"choices":[
  {"step_id":"57000000-0000-0000-0000-000000000001","menu_item_id":"f7000000-0000-0000-0000-000000000001"},
  {"step_id":"57000000-0000-0000-0000-000000000002","menu_item_id":"f7000000-0000-0000-0000-000000000002"},
  {"step_id":"57000000-0000-0000-0000-000000000003","menu_item_id":"f7000000-0000-0000-0000-000000000003"},
  {"step_id":"57000000-0000-0000-0000-000000000003","menu_item_id":"f7000000-0000-0000-0000-000000000004"}]}]', 'c7000000-0000-0000-0000-000000000003')$$,
  'P0001', 'Pick the right number of dishes for Snack', 'too many picks in a step');
select throws_ok($$select pg_temp.order_with('[{"menu_item_id":"f7000000-0000-0000-0000-0000000000c1","quantity":1,"choices":[
  {"step_id":"57000000-0000-0000-0000-000000000001","menu_item_id":"f7000000-0000-0000-0000-000000000001"},
  {"step_id":"57000000-0000-0000-0000-000000000002","menu_item_id":"f7000000-0000-0000-0000-000000000002"}]}]', 'c7000000-0000-0000-0000-000000000004')$$,
  'P0001', 'Pick the right number of dishes for Snack', 'too few picks in a step');
select throws_ok($$select pg_temp.order_with('[{"menu_item_id":"f7000000-0000-0000-0000-0000000000c1","quantity":1,"choices":[
  {"step_id":"57000000-0000-0000-0000-000000000003","menu_item_id":"f7000000-0000-0000-0000-000000000006"}]}]', 'c7000000-0000-0000-0000-000000000005')$$,
  'P0001', 'This combo changed. Pick again.', 'a dish that is not an option of the step');
select throws_ok($$select pg_temp.order_with('[{"menu_item_id":"f7000000-0000-0000-0000-0000000000c1","quantity":1,"choices":[
  {"step_id":"57000000-0000-0000-0000-0000000000ff","menu_item_id":"f7000000-0000-0000-0000-000000000001"}]}]', 'c7000000-0000-0000-0000-000000000006')$$,
  'P0001', 'This combo changed. Pick again.', 'an unknown step');

reset role;
update public.menu_items set is_active = false where id = 'f7000000-0000-0000-0000-000000000004';
set local role authenticated;
select throws_ok($$select pg_temp.order_with('[{"menu_item_id":"f7000000-0000-0000-0000-0000000000c1","quantity":1,"choices":[
  {"step_id":"57000000-0000-0000-0000-000000000001","menu_item_id":"f7000000-0000-0000-0000-000000000001"},
  {"step_id":"57000000-0000-0000-0000-000000000002","menu_item_id":"f7000000-0000-0000-0000-000000000002"},
  {"step_id":"57000000-0000-0000-0000-000000000003","menu_item_id":"f7000000-0000-0000-0000-000000000004"}]}]', 'c7000000-0000-0000-0000-000000000007')$$,
  'P0001', 'item not available: Samosa', 'a sold-out pick is refused');
reset role;
update public.menu_items set is_active = false where id = 'f7000000-0000-0000-0000-000000000001';
set local role authenticated;
select throws_ok($$select pg_temp.order_with('[{"menu_item_id":"f7000000-0000-0000-0000-0000000000c1","quantity":1}]', 'c7000000-0000-0000-0000-000000000008')$$,
  'P0001', 'Pick the right number of dishes for Mohinga', 'defaults: a fixed dish that is out makes the combo unsellable');
reset role;

-- ── Kitchen ticket
select is((public.kitchen_ticket_items((select id from o_pick)) -> 0 ->> 'note'),
  'Mohinga-mm (no onion) + Tea-mm + Pe-mm x2', 'note: today''s flat text, now with each dish''s note');
select is((public.kitchen_ticket_items((select id from o_pick)) -> 0 -> 'children'),
  '[{"qty": 1, "name": "Mohinga-mm", "note": "no onion"}, {"qty": 1, "name": "Tea-mm", "note": null}, {"qty": 2, "name": "Pe-mm", "note": null}]'::jsonb,
  'children: one per dish, in step order, with notes');
select is((public.kitchen_ticket_items((select id from o_pick)) -> 0 ->> 'own_note'), null, 'own_note leaves the dishes out');
select is((public.kitchen_ticket_items((select id from o_pick)) -> 0 ->> 'extras'), null, 'extras: none on this combo');
select ok((public.kitchen_ticket_items((select id from o_pick)) -> 0) ? 'item_note', 'item_note: the line''s own typed note, sent apart from extras');
select results_eq($$select (i ->> 'price')::numeric, (i ->> 'extra_price')::numeric from jsonb_array_elements(public.kitchen_ticket_items((select id from o_pick))) i$$,
  $$values (109.00, 10.00)$$, 'price includes the pick''s charge');

-- ── A step deleted later leaves history intact
delete from public.combo_steps where id = '57000000-0000-0000-0000-000000000003';
select is((select count(*)::int from public.order_lines where order_id = (select id from o_pick) and kind = 'combo_member' and combo_step_id is null), 1,
  'the old line stays, its step reference cleared');

select * from finish();
rollback;
