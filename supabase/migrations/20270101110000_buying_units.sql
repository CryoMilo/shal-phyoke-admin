-- The units items are counted and bought in, set by admins in Settings > Units. buy_items keeps the id, so a new name shows everywhere.
create table public.buy_units (
  id text primary key check (length(trim(id)) between 1 and 20), -- made from the English name when it is added; never changes
  my text not null check (length(trim(my)) between 1 and 20),
  en text not null check (length(trim(en)) between 1 and 20),
  th text not null default '' check (length(th) <= 20),          -- for messages to vendors; empty: English
  collection boolean not null default false,                     -- many of a unit, like a dozen; each item says how many
  position int not null default 100,
  removed_at timestamptz                                         -- old orders still need its name
);

-- What the shop says: what was "pack" is a bag, and the packs of a counted unit are dozens.
update public.buy_items set buy_unit = null where buy_unit = unit and pack_size = 1;
update public.buy_items set buy_unit = 'dozen' where buy_unit = 'pack' and unit <> 'pack';
update public.buy_items set unit = 'pack' where unit = 'bag';
update public.buy_items set buy_unit = 'pack' where buy_unit = 'bag';
insert into public.buy_units (id, my, en, th, collection, position) values
  ('pack', 'ထုပ်', 'Bag', 'ถุง', false, 1),
  ('bottle', 'ဘူး', 'Bottle', 'ขวด', false, 2),
  ('kg', 'ကီလို', 'Kg', 'กก.', false, 3),
  ('piece', 'လုံး', 'Piece', 'ชิ้น', false, 4),
  ('box', 'ပုံး', 'Box', 'ลัง', false, 5),
  ('dozen', 'ဒါဇင်', 'Dozen', 'โหล', true, 6),
  ('tray', 'ဗန်း', 'Tray', 'ถาด', true, 7);
-- Any other unit an item has, typed by hand or from the old list. Only for deleted items: kept for its name, not on the list.
insert into public.buy_units (id, my, en, th, collection, position, removed_at)
  select u, coalesce(o.my, u), coalesce(o.en, u), coalesce(o.th, u), bool_and(bought), 50, case when bool_or(active) then null else now() end
  from (select unit as u, false as bought, removed_at is null as active from public.buy_items
    union all select buy_unit, true, removed_at is null from public.buy_items where buy_unit is not null) x
  left join (values ('can', 'ဘူး', 'Can', 'กระป๋อง'), ('bunch', 'စည်း', 'Bunch', 'กำ')) o (id, my, en, th) on o.id = x.u
  where u not in (select id from public.buy_units)
  group by u, o.my, o.en, o.th;

alter table public.buy_units enable row level security;
revoke all on public.buy_units from anon, authenticated;
grant select on public.buy_units to authenticated;
grant insert (id, my, en, th, collection), update (my, en, th, removed_at) on public.buy_units to authenticated;
create policy "buy_units: staff select" on public.buy_units for select to authenticated using ((select public.is_staff()));
create policy "buy_units: admin insert" on public.buy_units for insert to authenticated with check ((select public.is_admin()));
create policy "buy_units: admin update" on public.buy_units for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));

create function public.buy_unit_keep() returns trigger language plpgsql set search_path to '' as $$
begin
  if exists (select 1 from public.buy_items i where i.removed_at is null and new.id in (i.unit, i.buy_unit)) then
    raise exception 'Items still use it' using errcode = 'P0001';
  end if;
  return new;
end $$;
create trigger buy_unit_keep before update of removed_at on public.buy_units for each row when (new.removed_at is not null and old.removed_at is null) execute function public.buy_unit_keep();

-- Telegram writes in Burmese.
create function public.buy_unit_my(p_unit text) returns text language sql stable set search_path to '' as $$
  select coalesce((select u.my from public.buy_units u where u.id = p_unit), p_unit) $$;
revoke execute on function public.buy_unit_keep(), public.buy_unit_my(text) from public, anon, authenticated;

CREATE OR REPLACE FUNCTION public.buy_emergency_list(p_round uuid)
 RETURNS jsonb
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select jsonb_build_object(
    'lines', jsonb_agg(jsonb_build_object('name', i.name_my, 'qty', l.need, 'unit', public.buy_unit_my(coalesce(i.buy_unit, i.unit))) order by i.position, i.name_my),
    'by', (select string_agg(distinct added_name, ', ') from public.buy_lines where round_id = p_round))
  from public.buy_lines l join public.buy_items i on i.id = l.item_id where l.round_id = p_round
$function$
;

CREATE OR REPLACE FUNCTION public.buy_save_arrival(p_round uuid, p_lines jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r public.buy_rounds;
  v_missing jsonb;
begin
  perform public.buy_guard(false);
  r := public.buy_lock(p_round);
  if r.state <> 'ordered' then
    raise exception 'Already checked' using errcode = 'P0001';
  end if;
  if jsonb_typeof(p_lines) is distinct from 'array' or jsonb_array_length(p_lines) = 0
    or exists (select 1 from jsonb_array_elements(p_lines) l where coalesce(l ->> 'came', '') !~ '^\d{1,3}$') then
    raise exception 'Bad request' using errcode = 'P0001';
  end if;
  if public.jwt_role() <> 'admin' and (r.checker = public.my_employee_id()) is not true then
    raise exception 'Someone else is checking this. Reload the page' using errcode = '42501';
  end if;
  if exists (select 1 from jsonb_array_elements(p_lines) l where not exists (select 1 from public.buy_lines b
      where b.round_id = p_round and b.item_id::text = l ->> 'item' and b.order_qty > 0)) then
    raise exception 'Bad request' using errcode = 'P0001';
  end if;
  update public.buy_lines b set came_qty = (l.value ->> 'came')::int, came_at = now(), came_name = public.buy_actor()
  from jsonb_array_elements(p_lines) l where b.round_id = p_round and b.item_id::text = l.value ->> 'item';
  if exists (select 1 from public.buy_lines where round_id = p_round and order_qty > 0 and came_at is null) then
    return;
  end if;
  update public.buy_rounds set state = 'arrived', arrived_at = now() where id = p_round;
  select jsonb_agg(jsonb_build_object('name', i.name_my, 'ordered', b.order_qty, 'came', b.came_qty, 'unit', public.buy_unit_my(coalesce(i.buy_unit, i.unit))) order by i.position, i.name_my)
    into v_missing
  from public.buy_lines b join public.buy_items i on i.id = b.item_id where b.round_id = p_round and b.came_qty < b.order_qty;
  if v_missing is not null then
    perform public.telegram_post('buy_missing', null, jsonb_build_object('vendor', (select name from public.buy_vendors where id = r.vendor_id), 'lines', v_missing,
      'by', (select string_agg(distinct came_name, ', ') from public.buy_lines where round_id = p_round)));
  end if;
end $function$
;
