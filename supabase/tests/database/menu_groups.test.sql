-- Menu groups: items sharing a group share a category; the order page menu carries the group.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into public.menu_items (id, name_burmese, name_english, price, category, group_name) values
  ('cc000000-0000-0000-0000-000000000001', 'ဇလုံ(ချဉ်ပေါင်)', 'Zalone A', 40, 'Rice', 'ဇလုံ'),
  ('cc000000-0000-0000-0000-000000000002', 'ဇလုံ(ခရမ်းချဉ်သီး)', 'Zalone B', 40, 'Rice', 'ဇလုံ');
select throws_ok($$insert into public.menu_items (name_burmese, name_english, price, category, group_name) values ('x', 'x', 10, 'Noodles', 'ဇလုံ')$$,
  '23514', null, 'a group stays in one category');
select throws_ok($$update public.menu_items set category = 'Noodles' where id = 'cc000000-0000-0000-0000-000000000001'$$,
  '23514', null, 'moving one item out of its group''s category is refused');
select lives_ok($$update public.menu_items set group_name = null, category = 'Noodles' where id = 'cc000000-0000-0000-0000-000000000001'$$,
  'leaving the group first is fine');
select throws_ok($$update public.menu_items set group_name = ' ဇလုံ' where id = 'cc000000-0000-0000-0000-000000000002'$$,
  '23514', null, 'no stray spaces in a group name');

select * from finish();
rollback;
