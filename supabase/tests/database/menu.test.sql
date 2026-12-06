-- Phase 3 stage 2: archived menu items and the combo_members table.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

insert into public.menu_items (id, name_burmese, name_english, price, category) values
  ('f0000000-0000-0000-0000-000000000001', 'A', 'A', 50, 'Rice'),
  ('f0000000-0000-0000-0000-000000000002', 'B', 'B', 40, 'Noodles');
insert into public.menu_items (id, name_burmese, name_english, price, category, is_combo) values
  ('f0000000-0000-0000-0000-000000000003', 'C', 'C', 80, 'Rice', true);
insert into public.combo_members (combo_id, member_item_id, position) values
  ('f0000000-0000-0000-0000-000000000003', 'f0000000-0000-0000-0000-000000000001', 1),
  ('f0000000-0000-0000-0000-000000000003', 'f0000000-0000-0000-0000-000000000002', 2);

select results_eq(
  $$select member_item_id::text, quantity, position::int from public.combo_members
    where combo_id = 'f0000000-0000-0000-0000-000000000003' order by position$$,
  $$values ('f0000000-0000-0000-0000-000000000001', 1, 1), ('f0000000-0000-0000-0000-000000000002', 1, 2)$$,
  'combo members are rows with quantity and position');

select throws_ok($$insert into public.combo_members (combo_id, member_item_id, position)
  values ('f0000000-0000-0000-0000-000000000001', 'f0000000-0000-0000-0000-000000000002', 1)$$,
  '23514', null, 'only a combo can have members');

select throws_ok($$delete from public.menu_items where id = 'f0000000-0000-0000-0000-000000000001'$$,
  '23503', null, 'a combo member cannot be deleted');

select matches((select command from cron.job where jobname = 'activate-menu-items-daily'),
  'archived_at is null', 'the midnight job skips archived items');

select is((select count(*)::int from public.menu_items where category::text in ('Discontinued', 'Combo')), 0,
  'no Discontinued or Combo category rows');
select is((select count(*)::int from public.menu_items where archived_at is not null and is_active), 0,
  'archived items are inactive');

select * from finish();
rollback;
