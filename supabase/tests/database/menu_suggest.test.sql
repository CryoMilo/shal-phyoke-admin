-- If out, suggest: a dish can name another dish Pillow offers while it is out.
begin;
create extension if not exists pgtap with schema extensions;
select plan(2);

select has_column('public', 'menu_items', 'suggest_id', 'a dish can name a dish to suggest');
select fk_ok('public', 'menu_items', 'suggest_id', 'public', 'menu_items', 'id', 'it points at a dish');

select * from finish();
rollback;
