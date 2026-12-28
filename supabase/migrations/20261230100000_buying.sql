-- Buying system (docs/overhaul/2026-12-29-buying-system-design.md): vendors, items, and one round per order.
-- Staff read and write only through the functions in the next migration; admins edit vendors and items directly.

create table public.buy_vendors (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 40),
  days smallint[] not null default '{}' check (days <@ '{0,1,2,3,4,5,6}'::smallint[]), -- order days, 0 = Sunday
  order_at time not null default '09:00',
  count_by time not null default '22:00',
  days_before smallint not null default 1 check (days_before between 0 and 3),
  by_message boolean not null default true, -- false: ordered in their own app or shop, from a tick list
  lang text not null default 'my' check (lang in ('my', 'en', 'th')),
  intro text not null default '' check (length(intro) <= 500),
  category text, -- the Overheads grocery category; null: the vendor's name
  emergency boolean not null default false,
  position int not null default 0,
  removed_at timestamptz
);
create unique index buy_vendors_one_emergency on public.buy_vendors (emergency) where emergency;

create table public.buy_items (
  id uuid primary key default gen_random_uuid(),
  name_my text not null check (length(trim(name_my)) between 1 and 80),
  name_en text not null check (length(trim(name_en)) between 1 and 80),
  name_th text not null check (length(trim(name_th)) between 1 and 80),
  vendor_id uuid references public.buy_vendors (id) on delete set null,
  employee_id uuid references public.employees (id) on delete set null, -- who counts it
  place text not null default '' check (length(place) <= 40),
  unit text not null check (length(trim(unit)) between 1 and 20),     -- what is counted
  buy_unit text check (length(trim(buy_unit)) between 1 and 20),      -- what is bought; null: the same
  pack_size numeric(8,2) not null default 1 check (pack_size > 0),    -- how many units are in one bought
  kind text not null default 'num' check (kind in ('words', 'steps', 'num')),
  target numeric(8,2) not null default 0 check (target >= 0),
  usual_qty int not null default 1 check (usual_qty between 0 and 999), -- for words: how much to buy when low or out
  parts text[] check (parts is null or (cardinality(parts) between 2 and 4 and kind = 'num')), -- kept in two states (raw, cooked): counted apart, bought as one
  emergency boolean not null default false,
  position int not null default 0,
  removed_at timestamptz
);
create index buy_items_vendor on public.buy_items (vendor_id);
create index buy_items_employee on public.buy_items (employee_id);

-- Who takes turns checking what arrives.
create table public.buy_checkers (
  employee_id uuid primary key references public.employees (id) on delete cascade,
  position int not null default 0
);

create table public.buy_rounds (
  id uuid primary key default gen_random_uuid(),
  vendor_id uuid not null references public.buy_vendors (id) on delete restrict,
  state text not null default 'counting' check (state in ('counting', 'ready', 'ordered', 'arrived', 'done', 'skipped')),
  order_on date not null,
  count_by timestamptz, -- null: now
  sounded smallint not null default 0,
  ready_at timestamptz,
  ordered_at timestamptz,
  arrives_at timestamptz,
  arrived_at timestamptz,
  checker uuid references public.employees (id) on delete set null, -- whose turn it is to check it; picked on the day it arrives
  checker_at timestamptz,
  paid_how text check (paid_how in ('paid', 'later', 'drawer')),
  record_id uuid references public.overhead_records (id) on delete set null,
  created_at timestamptz not null default clock_timestamp()
);
create unique index buy_rounds_one_open on public.buy_rounds (vendor_id) where state in ('counting', 'ready');
create index buy_rounds_vendor on public.buy_rounds (vendor_id, order_on);
create index buy_rounds_checker on public.buy_rounds (checker);
create index buy_rounds_record on public.buy_rounds (record_id);

create table public.buy_lines (
  round_id uuid not null references public.buy_rounds (id) on delete cascade,
  item_id uuid not null references public.buy_items (id) on delete restrict,
  person uuid references public.employees (id) on delete set null, -- whose item it is: they count it
  helper uuid references public.employees (id) on delete set null, -- who volunteered to count it this time
  left_parts jsonb,
  left_qty numeric, -- null for items counted in words
  buy_name text, -- who said it must be bought for sure
  counted_at timestamptz,
  counted_name text,
  need int not null default 0,
  order_qty int not null default 0,
  bought boolean, -- null: not wanted
  came_qty int,
  came_at timestamptz,
  came_name text,
  added_name text,
  primary key (round_id, item_id)
);
create index buy_lines_item on public.buy_lines (item_id);
create index buy_lines_person on public.buy_lines (person);
create index buy_lines_helper on public.buy_lines (helper);

-- Emergency orders: everyone here adds something or passes.
create table public.buy_answers (
  round_id uuid not null references public.buy_rounds (id) on delete cascade,
  employee_id uuid not null references public.employees (id) on delete cascade,
  answer text not null check (answer in ('added', 'passed')),
  by_name text,
  primary key (round_id, employee_id)
);
create index buy_answers_employee on public.buy_answers (employee_id);

alter table public.buy_vendors enable row level security;
alter table public.buy_items enable row level security;
alter table public.buy_checkers enable row level security;
alter table public.buy_rounds enable row level security;
alter table public.buy_lines enable row level security;
alter table public.buy_answers enable row level security;
revoke all on public.buy_vendors, public.buy_items, public.buy_checkers, public.buy_rounds, public.buy_lines, public.buy_answers from anon, authenticated;
grant select on public.buy_vendors, public.buy_items, public.buy_checkers, public.buy_rounds, public.buy_lines, public.buy_answers to authenticated;
-- Not the emergency mark, and not removed_at: a vendor is deleted through buy_delete_vendor.
grant insert (name, days, order_at, count_by, days_before, by_message, lang, intro, category, position),
  update (name, days, order_at, count_by, days_before, by_message, lang, intro, category, position) on public.buy_vendors to authenticated;
grant insert, update on public.buy_items to authenticated;
create policy "buy_vendors: admin select" on public.buy_vendors for select to authenticated using ((select public.is_admin()));
create policy "buy_vendors: admin insert" on public.buy_vendors for insert to authenticated with check ((select public.is_admin()));
create policy "buy_vendors: admin update" on public.buy_vendors for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "buy_items: admin select" on public.buy_items for select to authenticated using ((select public.is_admin()));
create policy "buy_items: admin insert" on public.buy_items for insert to authenticated with check ((select public.is_admin()));
create policy "buy_items: admin update" on public.buy_items for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "buy_checkers: admin select" on public.buy_checkers for select to authenticated using ((select public.is_admin()));
create policy "buy_rounds: admin select" on public.buy_rounds for select to authenticated using ((select public.is_admin()));
create policy "buy_lines: admin select" on public.buy_lines for select to authenticated using ((select public.is_admin()));
create policy "buy_answers: admin select" on public.buy_answers for select to authenticated using ((select public.is_admin()));

-- Phones look again after any change. Nothing about the change is in the message.
create function public.buy_broadcast() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform realtime.send(jsonb_build_object('op', tg_op), tg_op, 'shop:buying', true);
  return null;
end $$;
revoke execute on function public.buy_broadcast() from public, anon, authenticated;
create trigger buy_broadcast after insert or update or delete on public.buy_rounds for each statement execute function public.buy_broadcast();
create trigger buy_broadcast after insert or update or delete on public.buy_lines for each statement execute function public.buy_broadcast();
create trigger buy_broadcast after insert or update or delete on public.buy_answers for each statement execute function public.buy_broadcast();
-- Someone is off: their items ask for a volunteer at once.
create trigger buy_broadcast after insert or update or delete on public.employee_absences for each statement execute function public.buy_broadcast();
create policy "shop buying: staff receive" on realtime.messages for select to authenticated
  using (realtime.topic() = 'shop:buying' and (select public.is_staff()));

-- Only Makro's order days are known; the admins set the others in the app. The preset texts are drafts.
insert into public.buy_vendors (name, days, by_message, lang, intro, category, emergency, position) values
  ('Makro', '{3,6}', false, 'my', '', 'Makro', false, 1),
  ('Myanmar Zayy', '{}', true, 'my', 'မင်္ဂလာပါ ဒီနေ့ မှာချင်တာတွေပါ', 'Local dry goods', false, 2),
  ('Veg', '{}', true, 'th', 'สวัสดี ขอสั่งผักตามนี้', 'Vegetables', false, 3),
  ('Packaging', '{}', true, 'th', 'สวัสดี ขอสั่งของตามนี้', 'Packaging', false, 4),
  ('Rice noodles', '{}', true, 'my', 'မင်္ဂလာပါ မုန့်ဖတ် မှာချင်လို့ပါ', 'Rice noodles', false, 5),
  ('Emergency', '{}', false, 'my', '', 'Emergency', true, 6);

-- The pages show in the menu; Settings › Pages each role sees can switch them off.
update public.app_settings set value = jsonb_set(jsonb_set(value,
    '{permissions,admin}', (value #> '{permissions,admin}') || '["/buying"]'),
    '{permissions,staff}', (value #> '{permissions,staff}') || '["/stock"]')
where key = 'sidebar_permissions' and jsonb_typeof(value #> '{permissions,admin}') = 'array' and jsonb_typeof(value #> '{permissions,staff}') = 'array'
  and not (value #> '{permissions,staff}') ? '/stock';
