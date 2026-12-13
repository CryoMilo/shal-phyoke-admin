-- An undone count is kept for admins: without it, a correct count could be undone and recounted lower
-- with no trace. A count an admin fixed can't be undone by staff.

create table public.cash_undos (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  kind text not null,
  record jsonb not null, -- the cash_records row as it was
  undone_by_name text,
  undone_at timestamptz not null default now()
);
create index cash_undos_day on public.cash_undos (day);
alter table public.cash_undos enable row level security;
create policy "cash_undos: admin select" on public.cash_undos for select to authenticated using ((select public.is_admin()));
revoke all on public.cash_undos from anon;

create or replace function public.undo_cash_count(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.cash_records;
begin
  if not (select public.can_use('pos')) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  perform pg_advisory_xact_lock(hashtext('record_cash_count'));
  select * into r from public.cash_records where id = p_id and kind in ('opening', 'close');
  if r.id is null or r.day <> (now() at time zone 'Asia/Bangkok')::date then
    raise exception 'count not found' using errcode = 'P0002';
  end if;
  if exists (select 1 from public.cash_records x where x.day = r.day and x.kind in ('opening', 'close') and x.created_at > r.created_at) then
    raise exception 'only the latest count can be undone' using errcode = 'P0001';
  end if;
  if r.created_at < now() - interval '20 minutes' then
    raise exception 'undo is only for 20 minutes; ask an admin to fix it' using errcode = 'P0001';
  end if;
  if r.fixed_at is not null then
    raise exception 'an admin fixed this count; ask an admin to change it' using errcode = 'P0001';
  end if;
  insert into public.cash_undos (day, kind, record, undone_by_name)
  values (r.day, r.kind, to_jsonb(r), public.current_actor_name());
  delete from public.cash_records where id = p_id; -- its cash_slips go with it (on delete cascade)
end;
$$;
