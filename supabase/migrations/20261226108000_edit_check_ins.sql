-- Admins edit a day's check-in and check-out (Damian, 2026-12-25).
alter table public.staff_check_ins add column was timestamptz; -- the first recorded time, once an admin changed it

create function public.keep_first_time() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.was := coalesce(old.was, old.at);
  return new;
end $$;
create trigger staff_check_ins_keep_first_time before update of at on public.staff_check_ins
  for each row when (old.status = 'ok' and new.at is distinct from old.at) execute function public.keep_first_time();

-- The day as it should be. An empty check-out takes it away; both empty take the day away. Taken-away rows stay as
-- declined, so nothing is lost. A time left as it was keeps how it was made.
create function public.edit_check_ins(p_employee uuid, p_date date, p_in time, p_out time, p_note text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_in time;
  v_out time;
  v_out_first boolean;
begin
  perform public.require_admin();
  perform pg_advisory_xact_lock(hashtext('staff_check_in'));
  select max(c.at at time zone 'Asia/Bangkok') filter (where c.kind = 'in')::time,
         max(c.at at time zone 'Asia/Bangkok') filter (where c.kind = 'out')::time into v_in, v_out
  from public.staff_check_ins c where c.employee_id = p_employee and c.work_date = p_date and c.status = 'ok';
  if v_in is null then
    raise exception 'That check-in is gone';
  end if;
  if p_in is null and p_out is not null then
    raise exception 'Clear the check-out too';
  end if;
  if p_out <= p_in then
    raise exception 'Check-out must be after check-in';
  end if;

  update public.staff_check_ins c
  set status = 'declined', note = nullif(trim(p_note), ''), decided_name = public.my_sign_in_name(), decided_at = now()
  where c.employee_id = p_employee and c.work_date = p_date
    and (p_in is null and c.status <> 'declined' or p_out is null and c.kind = 'out' and c.status = 'ok');
  if p_in is null then
    return;
  end if;

  -- add_check_in checks each time against the other, so a day moved past its old check-out moves the check-out first.
  v_out_first := p_out is not null and p_in >= v_out;
  if v_out_first then
    perform public.add_check_in(p_employee, 'out', p_date, p_out, p_note);
  end if;
  if p_in <> date_trunc('minute', v_in) then
    perform public.add_check_in(p_employee, 'in', p_date, p_in, p_note);
  end if;
  if p_out is not null and v_out_first is not true and p_out is distinct from date_trunc('minute', v_out)::time then
    perform public.add_check_in(p_employee, 'out', p_date, p_out, p_note);
  end if;
end $$;

revoke execute on function public.keep_first_time(), public.edit_check_ins(uuid, date, time, time, text) from public, anon, authenticated;
grant execute on function public.edit_check_ins(uuid, date, time, time, text) to authenticated;
