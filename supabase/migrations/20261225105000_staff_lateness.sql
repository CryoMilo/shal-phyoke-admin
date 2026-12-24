-- Lateness (Damian, 2026-12-24; docs/overhaul/2026-12-24-staff-penalties-design.md).
-- Lates, steps and owed time are worked out from the check-ins on every read. Only what people did is stored,
-- so excusing one late, approving a day off or fixing a time recounts everything after it.

alter table public.check_in_settings add column lateness_from date; -- the first day that counts; null while off

-- The shift that day, so changing someone's shift later never rewrites old lates. Null: the day never counts.
alter table public.staff_check_ins add column shift_start time, add column shift_end time;
alter table public.staff_check_ins drop constraint staff_check_ins_via_check;
alter table public.staff_check_ins add constraint staff_check_ins_via_check check (via in ('wifi', 'location', 'admin', 'auto'));

create function public.keep_shift() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if public.is_shop_day(new.work_date) then
    select e.shift_start, e.shift_end into new.shift_start, new.shift_end
    from public.employees e where e.id = new.employee_id and e.shift_end > e.shift_start;
  end if;
  return new;
end $$;
create trigger staff_check_ins_keep_shift before insert on public.staff_check_ins for each row execute function public.keep_shift();

-- What an admin did about one late. talked_nth and done_nth: the step it was for, so a higher step asks again.
create table public.staff_late_marks (
  employee_id uuid not null references public.employees (id) on delete cascade,
  work_date date not null,
  excused_by text,
  excused_at timestamptz,
  reason text,
  talked_nth int,
  talked_by text,
  talked_at timestamptz,
  cleaning text check (cleaning in ('fridge', 'ice_bucket')),
  done_nth int,
  done_by text,
  done_at timestamptz,
  primary key (employee_id, work_date)
);

-- A warning as the person read it. It is withdrawn when that day no longer has the same step.
create table public.staff_warnings (
  employee_id uuid not null references public.employees (id) on delete cascade,
  work_date date not null,
  level text not null,
  nth int not null,
  body text not null,
  read_at timestamptz not null default now(),
  primary key (employee_id, work_date, level, nth)
);
alter table public.staff_late_marks enable row level security;
alter table public.staff_warnings enable row level security;
revoke all on public.staff_late_marks, public.staff_warnings from anon, authenticated;

-- ── Worked out ──
-- Every day that counts. after_end: minutes past the shift end (negative: left early); null with no real check-out.
create function public.lateness_days(p_employee uuid) returns table (employee_id uuid, work_date date, in_at timestamptz,
  shift_start time, minutes int, level text, excused boolean, nth int, after_end int, missed boolean, owed int, extra int)
language sql stable security definer set search_path = '' as $$
  with d as (
    select i.employee_id, i.work_date, i.at as in_at, i.shift_start,
      greatest(trunc(extract(epoch from i.at - ((i.work_date + i.shift_start) at time zone 'Asia/Bangkok')) / 60), 0)::int as minutes,
      case when o.via <> 'auto' then trunc(extract(epoch from o.at - ((i.work_date + i.shift_end) at time zone 'Asia/Bangkok')) / 60)::int end as after_end,
      coalesce(o.via = 'auto', false) as missed, m.excused_at is not null as excused
    from public.staff_check_ins i
    join public.check_in_settings s on i.work_date >= s.lateness_from
    left join public.staff_check_ins o on o.employee_id = i.employee_id and o.work_date = i.work_date and o.kind = 'out' and o.status = 'ok'
    left join public.staff_late_marks m on m.employee_id = i.employee_id and m.work_date = i.work_date
    where i.kind = 'in' and i.status = 'ok' and i.shift_start is not null and (p_employee is null or i.employee_id = p_employee)
      and not exists (select 1 from public.employee_absences a
        where a.employee_id = i.employee_id and a.absence_date = i.work_date and a.status = 'approved')
  ), l as (
    select d.*, case when d.minutes > 45 then 'long' when d.minutes > 10 then 'mid' when d.minutes > 0 then 'small' end as level from d
  ), c as (
    select l.*, case when l.excused or l.level is null then null
      when l.level = 'long' then count(*) filter (where not l.excused)
        over (partition by l.employee_id, l.level order by l.work_date range between interval '1 year -1 day' preceding and current row)
      else count(*) filter (where not l.excused) over (partition by l.employee_id, l.level, date_trunc('month', l.work_date) order by l.work_date)
      end::int as nth
    from l
  )
  select c.employee_id, c.work_date, c.in_at, c.shift_start, c.minutes, c.level, c.excused, c.nth, c.after_end, c.missed,
    case when c.level = 'mid' and not c.excused or c.level = 'long' and c.nth < 6 then c.minutes
         when c.level = 'small' and c.nth = 5 then 60 else 0 end
      + case when c.missed then 30 else greatest(-coalesce(c.after_end, 0), 0) end,
    case when c.after_end >= 15 and c.nth is null then c.after_end else 0 end
  from c
$$;

-- Extra time pays off what is owed up to the end of its month; what is left of it then ends, what is owed carries on.
create function public.lateness_balance(p_employee uuid) returns table (owes int, since date, missed boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  r record;
  v_total int := 0;
begin
  owes := 0;
  for r in select sum(d.owed)::int as owed, sum(d.extra)::int as extra from public.lateness_days(p_employee) d
           group by date_trunc('month', d.work_date) order by date_trunc('month', d.work_date) loop
    v_total := v_total + r.owed;
    owes := greatest(owes + r.owed - r.extra, 0);
  end loop;
  missed := false;
  -- The oldest is paid off first.
  if owes > 0 then
    select min(x.work_date), bool_or(x.missed) into since, missed from (
      select d.work_date, d.missed, d.owed, sum(d.owed) over (order by d.work_date) as so_far from public.lateness_days(p_employee) d) x
    where x.owed > 0 and x.so_far > v_total - owes;
  end if;
  return next;
end $$;

-- Every late with its step. 4th and 5th over 45 minutes, and the 5th up to 10: the warning waits for the talk.
create function public.late_steps(p_employee uuid) returns table (employee_id uuid, work_date date, in_at timestamptz, shift_start time,
  minutes int, level text, nth int, excused boolean, excused_by text, reason text, needs_talk boolean, warned boolean, last boolean,
  cleaning text, duty text, until date, done boolean, read_at timestamptz)
language sql stable security definer set search_path = '' as $$
  with a as (
    select d.*, m.excused_by, m.reason, m.cleaning, m.done_nth,
      coalesce(d.level = 'small' and d.nth = 5 or d.level = 'long' and d.nth in (4, 5), false) as has_talk,
      coalesce(m.talked_nth >= d.nth and (d.level <> 'long' or d.nth <> 4 or m.cleaning is not null), false) as talked
    from public.lateness_days(p_employee) d
    left join public.staff_late_marks m on m.employee_id = d.employee_id and m.work_date = d.work_date
    where d.level is not null
  ), b as (
    select a.*, coalesce(a.has_talk and a.talked or a.level = 'long' and a.nth in (2, 3), false) as warned,
      case when a.level = 'small' and a.nth = 3 then 'cleanup'
           when a.level = 'long' and a.nth in (2, 3) then 'grease'
           when a.level = 'long' and a.nth = 4 and a.talked then a.cleaning end as duty
    from a
  )
  select b.employee_id, b.work_date, b.in_at, b.shift_start, b.minutes, b.level, b.nth, b.excused,
    case when b.excused then b.excused_by end, case when b.excused then b.reason end,
    b.has_talk and not b.talked, b.warned, coalesce(b.level = 'long' and b.nth = 5, false), b.cleaning, b.duty,
    case when b.duty = 'cleanup' then b.work_date + 6 end, coalesce(b.duty is not null and b.done_nth >= b.nth, false),
    w.read_at
  from b left join public.staff_warnings w on b.warned and w.employee_id = b.employee_id and w.work_date = b.work_date and w.level = b.level and w.nth = b.nth
$$;

-- The warning's words, English then Burmese. The Burmese is a draft for Damian to check.
create function public.warning_text(p_name text, p_date date, p_in timestamptz, p_start time, p_minutes int, p_level text, p_nth int, p_cleaning text) returns text
language sql stable set search_path = '' as $$
  with t as (select to_char(p_date, 'Dy FMDD Mon') as day, to_char(p_start, 'HH24:MI') as start,
    to_char(p_in at time zone 'Asia/Bangkok', 'HH24:MI') as came,
    case p_nth when 2 then '2nd' when 3 then '3rd' else p_nth || 'th' end as nth)
  select concat_ws(E'\n\n',
    format('%s, you were %s minutes late on %s. Your shift starts at %s and you checked in at %s.', p_name, p_minutes, t.day, t.start, t.came),
    case when p_level = 'small' then 'This is the 5th time up to 10 minutes this month. Please work one extra hour.'
         when p_nth = 5 then format('This is the 5th time over 45 minutes in 12 months, and your last warning. Please make up the %s minutes.', p_minutes)
         when p_nth = 4 then format('This is the 4th time over 45 minutes in 12 months. Please make up the %s minutes and clean the %s and the grease filter, alone.',
           p_minutes, replace(p_cleaning, '_', ' '))
         else format('This is the %s time over 45 minutes in 12 months. Please make up the %s minutes and clean the grease filter, alone.', t.nth, p_minutes) end,
    case when p_level = 'long' then case when p_nth = 5 then 'At the 6th time you can lose your job.'
         else 'At the 5th time you get a last warning. At the 6th you can lose your job.' end end,
    -- draft
    format(E'%s၊ %s မှာ %s မိနစ် နောက်ကျခဲ့ပါတယ်\nအလုပ်ချိန်က %s ဖြစ်ပြီး %s မှာ ရောက်ခဲ့ပါတယ်', p_name, t.day, p_minutes, t.start, t.came),
    case when p_level = 'small' then E'ဒီလထဲမှာ ၁၀ မိနစ်အထိ နောက်ကျတာ ၅ ကြိမ်မြောက်ပါ\nအချိန်ပို ၁ နာရီ လုပ်ပေးပါ'
         when p_nth = 5 then format(E'၁၂ လအတွင်း ၄၅ မိနစ်ကျော် နောက်ကျတာ ၅ ကြိမ်မြောက်ဖြစ်ပြီး နောက်ဆုံး သတိပေးစာပါ\nနောက်ကျတဲ့ %s မိနစ်ကို ပြန်လုပ်ပေးပါ', p_minutes)
         else format(E'၁၂ လအတွင်း ၄၅ မိနစ်ကျော် နောက်ကျတာ %s ကြိမ်မြောက်ပါ\nနောက်ကျတဲ့ %s မိနစ်ကို ပြန်လုပ်ပေးပြီး %sgrease filter ကို တစ်ယောက်တည်း သန့်ရှင်းပေးပါ',
           translate(p_nth::text, '234', '၂၃၄'), p_minutes,
           case when p_nth = 4 then case p_cleaning when 'fridge' then 'ရေခဲသေတ္တာ' else 'ရေခဲပုံး' end || 'နဲ့ ' else '' end) end,
    case when p_level = 'long' then case when p_nth = 5 then '၆ ကြိမ်မြောက်ဆိုရင် အလုပ်ပြုတ်နိုင်ပါတယ်'
         else E'၅ ကြိမ်မြောက်ဆိုရင် နောက်ဆုံး သတိပေးစာ ရပါမယ်\n၆ ကြိမ်မြောက်ဆိုရင် အလုပ်ပြုတ်နိုင်ပါတယ်' end end)
  from t
$$;

-- The last work day before today, if the app had to check them out.
create function public.last_auto_out(p_employee uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select case when d.missed then jsonb_build_object('date', d.work_date, 'at', o.at) end
  from public.lateness_days(p_employee) d
  left join public.staff_check_ins o on o.employee_id = d.employee_id and o.work_date = d.work_date and o.kind = 'out' and o.status = 'ok'
  where d.work_date < (now() at time zone 'Asia/Bangkok')::date order by d.work_date desc limit 1
$$;

-- ── Staff: only their own ──
create function public.my_lateness() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_me uuid := public.my_employee_id();
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
  v_name text;
begin
  if v_me is null or (select s.lateness_from from public.check_in_settings s) is null then return null; end if;
  select e.name into v_name from public.employees e where e.id = v_me;
  return (select jsonb_build_object(
      'small', count(*) filter (where s.level = 'small' and s.work_date >= date_trunc('month', v_today)::date and not s.excused),
      'long', count(*) filter (where s.level = 'long' and s.work_date > v_today - interval '1 year' and not s.excused),
      'owes', (select b.owes from public.lateness_balance(v_me) b),
      'late_today', coalesce(max(s.minutes) filter (where s.work_date = v_today and not s.excused), 0),
      'extra_today', coalesce((select d.extra from public.lateness_days(v_me) d where d.work_date = v_today), 0),
      'auto', public.last_auto_out(v_me),
      'duties', coalesce(jsonb_agg(jsonb_build_object('date', s.work_date, 'duty', s.duty, 'until', s.until) order by s.work_date)
        filter (where s.duty is not null and not s.done and (s.until is null or s.until >= v_today)), '[]'::jsonb),
      'warnings', coalesce(jsonb_agg(jsonb_build_object('date', s.work_date, 'minutes', s.minutes, 'nth', s.nth, 'last', s.last,
          'text', public.warning_text(v_name, s.work_date, s.in_at, s.shift_start, s.minutes, s.level, s.nth, s.cleaning)) order by s.work_date)
        filter (where s.warned and s.read_at is null), '[]'::jsonb))
    from public.late_steps(v_me) s);
end $$;

create function public.read_warning(p_date date, p_nth int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.staff_warnings (employee_id, work_date, level, nth, body)
  select s.employee_id, s.work_date, s.level, s.nth, public.warning_text(e.name, s.work_date, s.in_at, s.shift_start, s.minutes, s.level, s.nth, s.cleaning)
  from public.late_steps(public.my_employee_id()) s join public.employees e on e.id = s.employee_id
  where s.employee_id = public.my_employee_id() and s.work_date = p_date and s.nth = p_nth and s.warned
  on conflict (employee_id, work_date, level, nth) do update set read_at = public.staff_warnings.read_at;
  if not found then raise exception 'This warning changed. Read it again'; end if;
end $$;

-- ── Admins ──
create function public.lateness_overview() returns jsonb
language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
begin
  perform public.require_admin();
  return jsonb_build_object('from', (select s.lateness_from from public.check_in_settings s),
    'people', (select coalesce(jsonb_agg(jsonb_build_object('employee_id', e.id, 'owes', b.owes, 'since', b.since, 'missed', b.missed,
        'auto', public.last_auto_out(e.id),
        'lates', (select coalesce(jsonb_agg(to_jsonb(s) - 'employee_id' order by s.work_date desc), '[]'::jsonb) from public.late_steps(e.id) s
          where s.work_date > v_today - interval '1 year'),
        'warnings', (select coalesce(jsonb_agg(jsonb_build_object('date', w.work_date, 'nth', w.nth, 'level', w.level, 'body', w.body, 'read_at', w.read_at,
            'withdrawn', w.work_date >= c.lateness_from and not exists (select 1 from public.late_steps(e.id) s
              where s.work_date = w.work_date and s.level = w.level and s.nth = w.nth)) order by w.work_date desc, w.read_at desc), '[]'::jsonb)
          from public.staff_warnings w cross join public.check_in_settings c where w.employee_id = e.id)) order by e.name), '[]'::jsonb)
      from public.employees e cross join lateral public.lateness_balance(e.id) b where e.is_active));
end $$;

create function public.excuse_late(p_employee uuid, p_date date, p_on boolean, p_reason text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  if not exists (select 1 from public.late_steps(p_employee) s where s.employee_id = p_employee and s.work_date = p_date) then
    raise exception 'They weren''t late that day';
  end if;
  insert into public.staff_late_marks as m (employee_id, work_date, excused_by, excused_at, reason)
  values (p_employee, p_date, case when p_on then public.my_sign_in_name() end, case when p_on then now() end, case when p_on then nullif(trim(p_reason), '') end)
  on conflict (employee_id, work_date) do update set excused_by = excluded.excused_by, excused_at = excluded.excused_at, reason = excluded.reason;
end $$;

create function public.late_talk(p_employee uuid, p_date date, p_cleaning text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  s record;
begin
  perform public.require_admin();
  select * into s from public.late_steps(p_employee) x where x.employee_id = p_employee and x.work_date = p_date and x.needs_talk;
  if not found then raise exception 'Nothing to do for that day'; end if;
  if s.level = 'long' and s.nth = 4 and p_cleaning is null then raise exception 'Choose the cleaning'; end if;
  insert into public.staff_late_marks as m (employee_id, work_date, talked_nth, talked_by, talked_at, cleaning)
  values (p_employee, p_date, s.nth, public.my_sign_in_name(), now(), case when s.level = 'long' and s.nth = 4 then p_cleaning end)
  on conflict (employee_id, work_date) do update set talked_nth = excluded.talked_nth, talked_by = excluded.talked_by, talked_at = excluded.talked_at, cleaning = excluded.cleaning;
end $$;

create function public.late_duty_done(p_employee uuid, p_date date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_nth int;
begin
  perform public.require_admin();
  select x.nth into v_nth from public.late_steps(p_employee) x where x.employee_id = p_employee and x.work_date = p_date and x.duty is not null;
  if not found then raise exception 'Nothing to do for that day'; end if;
  insert into public.staff_late_marks as m (employee_id, work_date, done_nth, done_by, done_at) values (p_employee, p_date, v_nth, public.my_sign_in_name(), now())
  on conflict (employee_id, work_date) do update set done_nth = excluded.done_nth, done_by = excluded.done_by, done_at = excluded.done_at;
end $$;

-- On counts from today. Off and on again starts every count again.
create function public.set_lateness(p_on boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.require_admin();
  update public.check_in_settings set lateness_from = case when p_on then coalesce(lateness_from, (now() at time zone 'Asia/Bangkok')::date) end where id;
end $$;

-- ── Forgotten check-outs ──
create function public.auto_check_out() returns void
language sql security definer set search_path = '' as $$
  insert into public.staff_check_ins (employee_id, work_date, kind, at, status, via)
  select i.employee_id, i.work_date, 'out', greatest((i.work_date + i.shift_end) at time zone 'Asia/Bangkok' - interval '30 minutes', i.at), 'ok', 'auto'
  from public.staff_check_ins i join public.check_in_settings s on i.work_date >= s.lateness_from
  where i.kind = 'in' and i.status = 'ok' and i.shift_end is not null and i.work_date < (now() at time zone 'Asia/Bangkok')::date
    and not exists (select 1 from public.staff_check_ins o where o.employee_id = i.employee_id and o.work_date = i.work_date and o.kind = 'out' and o.status <> 'declined')
  on conflict do nothing
$$;
select cron.schedule('auto-check-out', '5 17 * * *', 'select public.auto_check_out()'); -- 00:05 in Bangkok

-- Now only for days the app doesn't check people out by itself.
create or replace function public.check_ins_missing_out() returns table (employee_id uuid, work_date date)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Bangkok')::date;
begin
  perform public.require_admin();
  return query select i.employee_id, i.work_date from public.staff_check_ins i cross join public.check_in_settings s
    where i.kind = 'in' and i.status = 'ok' and i.work_date >= v_today - 7 and i.work_date < v_today
      and not coalesce(i.shift_end is not null and i.work_date >= s.lateness_from, false)
      and not exists (select 1 from public.staff_check_ins o where o.employee_id = i.employee_id
        and o.work_date = i.work_date and o.kind = 'out' and o.status <> 'declined')
    order by i.work_date;
end $$;

revoke execute on function public.keep_shift(), public.lateness_days(uuid), public.lateness_balance(uuid), public.late_steps(uuid),
  public.warning_text(text, date, timestamptz, time, int, text, int, text), public.last_auto_out(uuid), public.auto_check_out(),
  public.my_lateness(), public.read_warning(date, int), public.lateness_overview(), public.excuse_late(uuid, date, boolean, text),
  public.late_talk(uuid, date, text), public.late_duty_done(uuid, date), public.set_lateness(boolean) from public, anon, authenticated;
grant execute on function public.my_lateness(), public.read_warning(date, int), public.lateness_overview(), public.excuse_late(uuid, date, boolean, text),
  public.late_talk(uuid, date, text), public.late_duty_done(uuid, date), public.set_lateness(boolean) to authenticated;
