-- Buying > Assign: an item can be given to nobody (null), not only to a person.
create or replace function public.buy_assign(p jsonb) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform public.buy_guard(true);
  if exists (select 1 from jsonb_each_text(p) x where x.value is not null and not exists (select 1 from public.employees e where e.id::text = x.value and e.is_active)) then
    raise exception 'Bad request' using errcode = 'P0001';
  end if;
  update public.buy_items i set employee_id = x.value::uuid from jsonb_each_text(p) x where i.id::text = x.key;
end $$;
