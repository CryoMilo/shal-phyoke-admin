-- Monthly overheads as estimates and real records (docs/overhaul/phase4-overheads-design.md).
-- Lines carry a month's estimate per vendor or bill; records are what was actually spent against a line.
-- Salaries need no table: the estimate is staff base pay, the real figure is paid payslips.
-- The old monthly_overheads table stays as history; nothing here touches it.

create table public.overhead_lines (
  id uuid primary key default gen_random_uuid(),
  month date not null check (extract(day from month) = 1),
  sector text not null check (sector in ('groceries', 'bills')),
  name text not null check (length(btrim(name)) > 0),
  estimate numeric(10,2) not null default 0 check (estimate >= 0),
  position int not null default 0,
  created_at timestamptz not null default now(),
  unique (month, sector, name)
);

create table public.overhead_records (
  id uuid primary key default gen_random_uuid(),
  line_id uuid not null references public.overhead_lines (id) on delete restrict,
  amount numeric(10,2) not null check (amount > 0),
  note text,
  due_date date,
  paid_date date,
  created_by uuid default auth.uid(),
  created_by_name text,
  created_at timestamptz not null default now(),
  check (paid_date is not null or due_date is not null)
);
create index overhead_records_line on public.overhead_records (line_id);
create index overhead_records_unpaid on public.overhead_records (due_date) where paid_date is null;

alter table public.overhead_lines enable row level security;
alter table public.overhead_records enable row level security;
create policy "overhead_lines: admin all" on public.overhead_lines for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
create policy "overhead_records: admin all" on public.overhead_records for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
revoke all on public.overhead_lines, public.overhead_records from anon;

create function public.overhead_records_name() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.created_by_name := coalesce(new.created_by_name, public.current_actor_name());
  return new;
end;
$$;
create trigger overhead_records_name before insert on public.overhead_records
  for each row execute function public.overhead_records_name();

-- Make sure a month has its lines: copy the latest earlier month's, or start from the default list.
create function public.ensure_overhead_month(p_month date) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_month date := date_trunc('month', p_month)::date;
  v_from date;
begin
  if not (select public.is_admin()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if exists (select 1 from public.overhead_lines where month = v_month) then
    return;
  end if;
  select max(month) into v_from from public.overhead_lines where month < v_month;
  if v_from is not null then
    insert into public.overhead_lines (month, sector, name, estimate, position)
    select v_month, sector, name, estimate, position from public.overhead_lines where month = v_from
    on conflict do nothing;
  else
    -- First month ever. shortcut: starting estimates are placeholders (groceries split from the ฿200,000 a month, bills at 0); the admins set the real ones.
    insert into public.overhead_lines (month, sector, name, estimate, position) values
      (v_month, 'groceries', 'Makro', 110000, 1),
      (v_month, 'groceries', 'Vegetables', 40000, 2),
      (v_month, 'groceries', 'Local dry goods', 30000, 3),
      (v_month, 'groceries', 'Packaging', 15000, 4),
      (v_month, 'groceries', 'Emergency', 5000, 5),
      (v_month, 'bills', 'Rent', 0, 1),
      (v_month, 'bills', 'Electricity', 0, 2),
      (v_month, 'bills', 'Water', 0, 3),
      (v_month, 'bills', 'Internet', 0, 4),
      (v_month, 'bills', 'Ads', 0, 5),
      (v_month, 'bills', 'Gas', 0, 6)
    on conflict do nothing;
  end if;
end;
$$;
revoke execute on function public.ensure_overhead_month(date) from public, anon;
grant execute on function public.ensure_overhead_month(date) to authenticated;
