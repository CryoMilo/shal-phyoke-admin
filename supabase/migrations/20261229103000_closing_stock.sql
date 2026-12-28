-- Closing stock: what is left at the end of the shift, one report a day (docs/overhaul/mockups/2026-12-28-closing-stock.png).
-- A record only: it reads the stock check's numbers and never changes them.

create table public.closing_items (
  id uuid primary key default gen_random_uuid(),
  name text not null check (length(trim(name)) between 1 and 80),
  unit text not null default '' check (length(unit) <= 12),
  position int not null default 0,
  -- The stock check item whose number is shown beside it.
  stock_kind text check (stock_kind in ('shared', 'dish')),
  stock_id uuid,
  removed_at timestamptz,
  check ((stock_kind is null) = (stock_id is null))
);

create table public.closing_reports (
  day date primary key,
  -- [{ id, state: out | left | none, amount, unit, app }]: unit and the app's number as they were that day.
  lines jsonb not null check (jsonb_typeof(lines) = 'array'),
  saved_name text,
  saved_at timestamptz not null default clock_timestamp(),
  telegram_id bigint
);

alter table public.closing_items enable row level security;
alter table public.closing_reports enable row level security;
revoke all on public.closing_items, public.closing_reports from anon, authenticated;
grant select, insert, update on public.closing_items to authenticated;
grant select on public.closing_reports to authenticated;
create policy "closing_items: admin select" on public.closing_items for select to authenticated using ((select public.is_admin()));
create policy "closing_items: admin insert" on public.closing_items for insert to authenticated with check ((select public.is_admin()));
create policy "closing_items: admin update" on public.closing_items for update to authenticated using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "closing_reports: admin select" on public.closing_reports for select to authenticated using ((select public.is_admin()));

-- The day being closed: it turns at 07:00 with the stock counts, so a report saved after midnight is still tonight's.
create function public.closing_day() returns date language sql stable set search_path = '' as $$
  select ((now() at time zone 'Asia/Bangkok') - interval '7 hours')::date
$$;

-- One day to fill in or read: { day, items: [{ id, name, unit, app }], report: { lines, saved_name, saved_at } | null }.
-- Staff get today; admins any day. An old report keeps its own items, whatever was added or removed since.
create function public.closing_sheet(p_day date default null) returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := public.closing_day();
  v_day date := coalesce(p_day, v_today);
  v_report public.closing_reports;
begin
  if public.jwt_role() <> 'admin' and (public.jwt_role() <> 'staff' or v_day <> v_today) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into v_report from public.closing_reports where day = v_day;
  return jsonb_build_object('day', v_day,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'unit', i.unit, 'app', l."left") order by i.position, i.name)
      from public.closing_items i
      left join public.stock_left(null) l on v_day = v_today and l.kind = i.stock_kind and l.source_id = i.stock_id
      where v_report.lines @> jsonb_build_array(jsonb_build_object('id', i.id))
        or (i.removed_at is null and (v_report.day is null or v_day = v_today))), '[]'),
    'report', case when v_report.day is null then null
      else jsonb_build_object('lines', v_report.lines, 'saved_name', v_report.saved_name, 'saved_at', v_report.saved_at) end);
end $$;

-- p_seen: saved_at of the report being corrected (null: nobody had saved one), so nobody overwrites one they haven't seen.
create function public.save_closing(p_day date, p_lines jsonb, p_seen timestamptz) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_today date := public.closing_day();
  v_old public.closing_reports;
  v_lines jsonb;
begin
  if public.jwt_role() not in ('staff', 'admin') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if public.jwt_role() = 'staff' and p_day is distinct from v_today then
    raise exception 'A new day has started. Reload the page' using errcode = 'P0001';
  end if;
  if p_day is null or p_day > v_today or jsonb_typeof(p_lines) is distinct from 'array' then
    raise exception 'Bad request' using errcode = 'P0001';
  end if;
  if jsonb_array_length(p_lines) = 0 then
    raise exception 'Nothing to save' using errcode = 'P0001';
  end if;
  if exists (select 1 from jsonb_array_elements(p_lines) l where coalesce(l ->> 'state', '') not in ('out', 'left', 'none'))
    or (select count(distinct i.id) from jsonb_array_elements(p_lines) l join public.closing_items i on i.id::text = l ->> 'id') <> jsonb_array_length(p_lines) then
    raise exception 'Bad request' using errcode = 'P0001';
  end if;
  if exists (select 1 from jsonb_array_elements(p_lines) l where l ->> 'state' <> 'none' and nullif(trim(l ->> 'amount'), '') is not null
    and trim(l ->> 'amount') !~ '^(\d{1,4}([.]\d{1,2})?|(\d{1,3} )?\d{1,2}/[1-9]\d?)$') then
    raise exception 'Use a number like 3, 1.5 or 1/3' using errcode = 'P0001';
  end if;

  -- Two people saving at once: the second waits here, then sees the first one's report.
  perform pg_advisory_xact_lock(hashtext('closing_reports'), p_day - date '2000-01-01');
  select * into v_old from public.closing_reports where day = p_day;
  if v_old.saved_at is distinct from p_seen then
    raise exception '% saved this first. Check it, then change it', coalesce(v_old.saved_name, 'Someone') using errcode = 'P0001';
  end if;

  select jsonb_agg(jsonb_build_object('id', i.id, 'state', l ->> 'state',
      'amount', case when l ->> 'state' <> 'none' then nullif(trim(l ->> 'amount'), '') end,
      'unit', case when p_day = v_today then i.unit else coalesce(o ->> 'unit', i.unit) end,
      'app', case when p_day = v_today then to_jsonb(s."left") else o -> 'app' end) order by i.position, i.name)
    into v_lines
  from jsonb_array_elements(p_lines) l
  join public.closing_items i on i.id::text = l ->> 'id'
  left join jsonb_array_elements(coalesce(v_old.lines, '[]')) o on o ->> 'id' = i.id::text
  left join public.stock_left(null) s on p_day = v_today and s.kind = i.stock_kind and s.source_id = i.stock_id;

  insert into public.closing_reports (day, lines, saved_name) values (p_day, v_lines, public.current_actor_name())
  on conflict (day) do update set lines = excluded.lines, saved_name = excluded.saved_name, saved_at = excluded.saved_at;

  -- Wobble posts tonight's report once; a correction changes that message. A missed day filled in later stays quiet.
  if v_old.day is not null or p_day = v_today then
    perform public.telegram_post('closing_stock', null, jsonb_build_object('day', p_day, 'first', v_old.day is null));
  end if;
  return public.closing_sheet(p_day);
end $$;

-- What Wobble reads, for the telegram function (service role).
create function public.closing_report(p_day date) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('day', r.day, 'by', r.saved_name, 'saved_at', r.saved_at, 'telegram_id', r.telegram_id,
    'lines', (select jsonb_agg((l.value - 'id') || jsonb_build_object('name', i.name) order by l.ordinality)
      from jsonb_array_elements(r.lines) with ordinality l join public.closing_items i on i.id::text = l.value ->> 'id'))
  from public.closing_reports r where r.day = p_day
$$;

revoke execute on function public.closing_day(), public.closing_sheet(date), public.save_closing(date, jsonb, timestamptz), public.closing_report(date) from public, anon, authenticated;
grant execute on function public.closing_day(), public.closing_sheet(date), public.save_closing(date, jsonb, timestamptz) to authenticated;
grant execute on function public.closing_report(date) to service_role;
grant select, update on public.closing_reports to service_role;

-- The paper sheet's lines. Links go by name: a counted shared item, else a dish with its own stock check.
insert into public.closing_items (name, unit, position, stock_kind, stock_id)
select v.name, v.unit, v.n, case when s.id is not null then 'shared' when m.id is not null then 'dish' end, coalesce(s.id, m.id)
from (values
  (1, 'မုန့်ဟင်းခါးအရည် (၁)', '', null), (2, 'ကော်ရည်ခေါက်ဆွဲ', '', null), (3, 'မုန့်ဟင်းခါးအရည် (၂)', '', null),
  (4, 'ပဲဟူးနွေး', '', 'တို့ဖူးနွေး'), (5, 'အီကြာကွေး', '', 'အီကြာကွေး'), (6, 'ကြက်ပေါင်း', '', null),
  (7, 'ကြက်ရင်ပုံ', '', null), (8, 'ဖက်ထုပ်ကြက်', '', null), (9, 'Fried Beef', '', null),
  (10, 'ကြက်ပေါင်လုံးကြော်', '', 'Giant ကြက်ကြော်'), (11, 'ကြက်ပေါင်ကြော်', '', 'ကြက်ပေါင်ကြော်'),
  (12, 'လပ်ကီးခေါက်ဆွဲ', '', null), (13, 'ကြက်သွန်နှစ်', 'kg', null), (14, 'အာလူးနှပ်', 'kg', null)) v (n, name, unit, link)
left join lateral (select id from public.shared_items where counted and name_burmese = v.link order by id limit 1) s on true
left join lateral (select id from public.menu_items where s.id is null and requires_stock_check and archived_at is null and name_burmese = v.link order by id limit 1) m on true;

-- The page shows in the menu for both roles; Settings › Pages each role sees can switch it off.
update public.app_settings set value = jsonb_set(jsonb_set(value,
    '{permissions,admin}', (value #> '{permissions,admin}') || '["/closing-stock"]'),
    '{permissions,staff}', (value #> '{permissions,staff}') || '["/closing-stock"]')
where key = 'sidebar_permissions' and jsonb_typeof(value #> '{permissions,admin}') = 'array' and jsonb_typeof(value #> '{permissions,staff}') = 'array'
  and not (value #> '{permissions,staff}') ? '/closing-stock';
