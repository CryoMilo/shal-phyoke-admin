-- Phase 3 stage 2: archived menu items; combo steps (phase 4 combos).
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into public.menu_items (id, name_burmese, name_english, price, category) values
  ('f0000000-0000-0000-0000-000000000001', 'A', 'A', 50, 'Rice'),
  ('f0000000-0000-0000-0000-000000000002', 'B', 'B', 40, 'Noodles');
insert into public.menu_items (id, name_burmese, name_english, price, category, is_combo) values
  ('f0000000-0000-0000-0000-000000000003', 'C', 'C', 80, 'Rice', true);
with s as (insert into public.combo_steps (combo_id, label, min_pick, max_pick, position)
  values ('f0000000-0000-0000-0000-000000000003', 'Main', 1, 1, 1) returning id)
insert into public.combo_step_options (step_id, menu_item_id, is_default, position)
select id, m, true, p from s, (values ('f0000000-0000-0000-0000-000000000001'::uuid, 1), ('f0000000-0000-0000-0000-000000000002'::uuid, 2)) v(m, p);

select results_eq(
  $$select o.menu_item_id::text, o.quantity::int, o.position::int from public.combo_step_options o
    join public.combo_steps s on s.id = o.step_id
    where s.combo_id = 'f0000000-0000-0000-0000-000000000003' order by o.position$$,
  $$values ('f0000000-0000-0000-0000-000000000001', 1, 1), ('f0000000-0000-0000-0000-000000000002', 1, 2)$$,
  'combo steps hold their dishes as rows with quantity and position');

select throws_ok($$insert into public.combo_steps (combo_id, label, position)
  values ('f0000000-0000-0000-0000-000000000001', 'x', 1)$$,
  '23514', null, 'only a combo can have steps');

select throws_ok($$delete from public.menu_items where id = 'f0000000-0000-0000-0000-000000000001'$$,
  '23503', null, 'a dish offered in a combo cannot be deleted');

select matches((select command from cron.job where jobname = 'activate-menu-items-daily'),
  'archived_at is null', 'the midnight job skips archived items');

select is((select count(*)::int from public.menu_items where category::text in ('Discontinued', 'Combo')), 0,
  'no Discontinued or Combo category rows');
select is((select count(*)::int from public.menu_items where archived_at is not null and is_active), 0,
  'archived items are inactive');

select * from finish();
rollback;
