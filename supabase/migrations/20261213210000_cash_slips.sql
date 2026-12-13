-- Cash slips: each close count prints a slip in big type to roll with the drawer cash.
-- A separate table, not print_jobs: a print-bridge that hasn't been updated reads every print_jobs
-- row as a kitchen ticket, and never sees this table. The updated bridge prints and marks these.

create table public.cash_slips (
  id uuid primary key default gen_random_uuid(),
  cash_record_id uuid not null references public.cash_records (id) on delete cascade,
  label text not null,
  drawer_cash numeric(10,2) not null,
  change_bag numeric(10,2) not null,
  counted_by_name text,
  counted_at timestamptz not null,
  status text not null default 'pending' check (status in ('pending', 'printing', 'done', 'failed')),
  printed_at timestamptz,
  created_at timestamptz not null default now()
);
create index cash_slips_pending on public.cash_slips (created_at) where status = 'pending';
create index cash_slips_record on public.cash_slips (cash_record_id);

alter table public.cash_slips enable row level security;
-- Admins may look; slips are written only by the functions below and by the bridge (service role).
create policy "cash_slips: admin select" on public.cash_slips for select to authenticated using ((select public.is_admin()));
revoke all on public.cash_slips from anon;
alter publication supabase_realtime add table public.cash_slips;

-- p_label: "Morning close" or "Evening close"; a reprint reuses the label of the close's first slip.
create function public.queue_cash_slip(p_record_id uuid, p_label text default null) returns void
language sql security definer set search_path = '' as $$
  insert into public.cash_slips (cash_record_id, label, drawer_cash, change_bag, counted_by_name, counted_at)
  select r.id,
         coalesce(p_label,
                  (select s.label from public.cash_slips s where s.cash_record_id = r.id order by s.created_at limit 1),
                  case when exists (select 1 from public.cash_records e where e.day = r.day and e.kind = 'close' and e.created_at < r.created_at)
                       then 'Evening close' else 'Morning close' end),
         r.income, r.change_bag, r.created_by_name, r.created_at
  from public.cash_records r where r.id = p_record_id and r.kind = 'close';
$$;
revoke execute on function public.queue_cash_slip(uuid, text) from public, anon, authenticated;

-- Same checks as before; a close now also queues its slip. One count at a time (two tablets saving
-- together), and a close within 5 minutes of the last is the same close sent twice (a lost reply, a second tap).
create or replace function public.record_cash_count(p_kind text, p_change_bag numeric, p_income numeric) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_step jsonb;
  v_id uuid;
begin
  perform pg_advisory_xact_lock(hashtext('record_cash_count'));
  v_step := public.cash_next_step();
  if p_kind not in ('opening', 'close') then
    raise exception 'unknown count' using errcode = 'P0001';
  end if;
  if p_change_bag is null or p_income is null or p_change_bag < 0 or p_income < 0 then
    raise exception 'enter both amounts' using errcode = 'P0001';
  end if;
  if p_kind = 'opening' and v_step ->> 'next' <> 'opening' then
    raise exception 'today''s opening count is already in' using errcode = 'P0001';
  end if;
  if p_kind = 'close' and v_step ->> 'next' = 'done' then
    raise exception 'both sessions are already closed' using errcode = 'P0001';
  end if;
  if p_kind = 'close' and (v_step ->> 'last_close_at')::timestamptz > now() - interval '5 minutes' then
    raise exception 'this close is already saved' using errcode = 'P0001';
  end if;
  insert into public.cash_records (kind, change_bag, income) values (p_kind, p_change_bag, p_income) returning id into v_id;
  if p_kind = 'close' then
    perform public.queue_cash_slip(v_id, case when (v_step ->> 'closes')::int = 0 then 'Morning close' else 'Evening close' end);
  end if;
end;
$$;

-- Admins: print a close's slip again (paper jam, lost slip).
create function public.reprint_cash_slip(p_record_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (select public.is_admin()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  perform public.queue_cash_slip(p_record_id);
end;
$$;
revoke execute on function public.reprint_cash_slip(uuid) from public, anon;
grant execute on function public.reprint_cash_slip(uuid) to authenticated;
