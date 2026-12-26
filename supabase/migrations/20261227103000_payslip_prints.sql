-- Payslips printed on the shop's thermal printer.
-- Its own table, like cash_slips: pay must never go through print_jobs (POS reads those), and a print-bridge
-- that hasn't been updated never sees it. The app sends the finished text of the slip; the bridge draws it.

create table public.payslip_prints (
  id uuid primary key default gen_random_uuid(),
  payslip_id uuid not null references public.payslips (id) on delete cascade,
  slip jsonb not null check (jsonb_typeof(slip) = 'object'),
  status text not null default 'pending' check (status in ('pending', 'printing', 'done', 'failed')),
  printed_at timestamptz,
  created_at timestamptz not null default now()
);
create index payslip_prints_pending on public.payslip_prints (created_at) where status = 'pending';
create index payslip_prints_payslip on public.payslip_prints (payslip_id);

alter table public.payslip_prints enable row level security;
-- Admins may look; rows are written only by the function below and by the bridge (service role).
create policy "payslip_prints: admin select" on public.payslip_prints for select to authenticated using ((select public.is_admin()));
revoke all on public.payslip_prints from anon;
alter publication supabase_realtime add table public.payslip_prints;

create function public.print_payslip(p_payslip_id uuid, p_slip jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (select public.is_admin()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.payslip_prints (payslip_id, slip) values (p_payslip_id, p_slip);
end;
$$;
revoke execute on function public.print_payslip(uuid, jsonb) from public, anon;
grant execute on function public.print_payslip(uuid, jsonb) to authenticated;
