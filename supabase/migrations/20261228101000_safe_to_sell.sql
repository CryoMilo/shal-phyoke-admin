-- Safe to sell first (Damian, 2026-12-27): a full pot can't be counted, so a dish or counted shared item can have a number
-- that is always safe. Staff are asked once that many are sold; Still plenty starts another round.
-- safe_base: how many of today's were already covered by earlier Still plenty answers.
alter table public.menu_items
  add column safe_count integer check (safe_count between 1 and 999),
  add column safe_base integer not null default 0,
  add column safe_asked_at timestamptz,
  add column safe_sounded integer not null default 0;
alter table public.shared_items
  add column safe_count integer check (safe_count between 1 and 999),
  add column safe_base integer not null default 0,
  add column safe_asked_at timestamptz,
  add column safe_sounded integer not null default 0;

-- Everything still under its safe number or just past it, not counted today. sold: POS and paid app orders, food kept for
-- approved requests, and requests waiting for approval, since the last Still plenty.
create function public.stock_safe()
 returns table(kind text, source_id uuid, name text, safe integer, sold integer, asking boolean, asked_at timestamptz)
 language sql stable security definer set search_path to ''
as $function$
  with src as (
    select 'shared'::text as kind, s.id, s.name_burmese as name, s.safe_count, s.safe_base, s.safe_asked_at
    from public.shared_items s where s.counted and s.stock_count is null and s.safe_count is not null
    union all
    select 'dish', m.id, m.name_burmese, m.safe_count, m.safe_base, m.safe_asked_at
    from public.menu_items m where m.stock_count is null and m.safe_count is not null and m.archived_at is null
      and exists (select 1 from public.stock_sources(m.id) ss where ss.kind = 'dish')
  ),
  waiting as (
    select ss.kind, ss.source_id, sum(u.qty * ss.uses)::int as qty
    from public.bot_orders d
    cross join lateral jsonb_array_elements(d.items) it
    cross join lateral (
      select (it.value ->> 'menu_item_id')::uuid as id, (it.value ->> 'quantity')::int as qty
      union all select (e.value ->> 'menu_item_id')::uuid, (e.value ->> 'quantity')::int * (it.value ->> 'quantity')::int from jsonb_array_elements(coalesce(it.value -> 'extras', '[]')) e
      union all select (c.value ->> 'menu_item_id')::uuid, (it.value ->> 'quantity')::int from jsonb_array_elements(coalesce(it.value -> 'choices', '[]')) c) u
    cross join lateral public.stock_sources(u.id) ss
    where d.source = 'page' and d.status = 'approval_wait'
    group by 1, 2
  ),
  used as (
    select src.*, greatest(0, public.stock_sold(src.kind, src.id, date_trunc('day', now() at time zone 'Asia/Bangkok') at time zone 'Asia/Bangkok')
      + coalesce((select sum(h.qty) from public.stock_holds h where h.kind = src.kind and h.source_id = src.id and h.until > now()), 0)
      + coalesce((select w.qty from waiting w where w.kind = src.kind and w.source_id = src.id), 0)
      - src.safe_base)::int as n
    from src
  )
  select u.kind, u.id, u.name, u.safe_count, u.n, u.n >= u.safe_count, u.safe_asked_at from used u;
$function$;
revoke all on function public.stock_safe() from public, anon;
grant execute on function public.stock_safe() to authenticated, service_role;

-- The answer at the mark: a count, or null for Still plenty. False when someone answered first.
create function public.stock_safe_answer(p_kind text, p_id uuid, p_n integer)
 returns boolean language plpgsql security definer set search_path to ''
as $function$
declare
  v_sold integer;
begin
  if coalesce(auth.role(), '') in ('anon', 'authenticated') and public.jwt_role() not in ('staff', 'admin') then
    raise exception 'only staff and admins answer stock checks' using errcode = '42501';
  end if;
  if p_kind = 'shared' then
    perform 1 from public.shared_items where id = p_id for update;
  else
    perform 1 from public.menu_items where id = p_id for no key update;
  end if;
  select sold into v_sold from public.stock_safe() where kind = p_kind and source_id = p_id and asking;
  if not found then
    return false;
  end if;
  if p_n is not null then
    perform public.set_stock(p_kind, p_id, p_n);
    return true;
  end if;
  if p_kind = 'shared' then
    update public.shared_items set safe_base = safe_base + v_sold where id = p_id;
  else
    update public.menu_items set safe_base = safe_base + v_sold where id = p_id;
  end if;
  perform public.stock_tick();
  return true;
end;
$function$;
revoke all on function public.stock_safe_answer(text, uuid, integer) from public, anon;
grant execute on function public.stock_safe_answer(text, uuid, integer) to authenticated, service_role;

CREATE OR REPLACE FUNCTION public.stock_board()
 RETURNS jsonb
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
  if public.jwt_role() not in ('staff', 'admin') then
    raise exception 'pos only' using errcode = '42501';
  end if;
  return jsonb_build_object('asks', coalesce((
    select jsonb_agg(jsonb_build_object('id', d.id, 'count_at', d.count_at, 'asks', (
      select jsonb_agg(jsonb_build_object(
        'index', a.ordinality - 1, 'kind', a.value ->> 'kind', 'source_id', a.value ->> 'source_id',
        'name', a.value ->> 'name', 'need', (a.value ->> 'need')::int,
        'used', coalesce(a.value -> 'used', '[]'::jsonb),
        'dishes', case when a.value ->> 'kind' = 'shared' then coalesce((
          select jsonb_agg(distinct jsonb_build_object('name', m.name_burmese, 'uses', l.uses))
          from jsonb_array_elements(d.items) it
          cross join lateral (
            select (it.value ->> 'menu_item_id')::uuid as id
            union select (e.value ->> 'menu_item_id')::uuid from jsonb_array_elements(coalesce(it.value -> 'extras', '[]')) e
            union select (c.value ->> 'menu_item_id')::uuid from jsonb_array_elements(coalesce(it.value -> 'choices', '[]')) c) u
          join public.menu_item_shared_items l on l.menu_item_id = u.id and l.shared_item_id = (a.value ->> 'source_id')::uuid
          join public.menu_items m on m.id = u.id), '[]') else '[]' end)
        order by a.ordinality)
      from jsonb_array_elements(d.asks) with ordinality a
      where a.value -> 'answer' = 'null'::jsonb))
      order by d.count_at)
    from public.bot_orders d
    where d.source = 'page' and d.status = 'approval_wait'
      and exists (select 1 from jsonb_array_elements(d.asks) a where a.value -> 'answer' = 'null'::jsonb)), '[]'),
    -- Items that ran out or are cooking. since: when the shop was asked; ordered: already sold or kept from the batch to come.
    'items', coalesce((
      select jsonb_agg(jsonb_build_object('id', s.id, 'name', s.name_burmese, 'state', l.state, 'since', s.asked_at, 'until', s.cook_until,
          'ordered', case when s.cook_at is null then 0 else public.stock_sold('shared', s.id, s.cook_at) + l.kept end) order by s.asked_at nulls last, s.cook_until)
      from public.stock_left(null) l join public.shared_items s on l.kind = 'shared' and s.id = l.source_id
      where l.state in ('out', 'cooking')), '[]'),
    -- Safe to sell first: what reached its number and waits for a count or Still plenty.
    'safe', coalesce((
      select jsonb_agg(jsonb_build_object('kind', f.kind, 'source_id', f.source_id, 'name', f.name, 'safe', f.safe, 'sold', f.sold, 'since', f.asked_at) order by f.asked_at nulls last)
      from public.stock_safe() f where f.asking), '[]'));
end;
$function$;

CREATE OR REPLACE FUNCTION public.stock_tick()
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
  r record;
  v_open boolean;
  v_play boolean := false;
  v_new text[] := '{}';
  v_url text;
  v_secret text;
begin
  for r in
    select s.id, s.asked_at, s.sounded, l.state, l.cook_until
    from public.shared_items s left join public.stock_left(null) l on l.kind = 'shared' and l.source_id = s.id
    where s.counted order by s.id
  loop
    v_open := coalesce(r.state = 'out' or (r.state = 'cooking' and r.cook_until <= now()), false);
    if not v_open then
      if r.asked_at is not null then
        update public.shared_items set asked_at = null, sounded = 0 where id = r.id;
      end if;
    elsif r.asked_at is null then
      update public.shared_items set asked_at = now(), sounded = 1 where id = r.id;
      v_play := true;
    elsif r.sounded < 3 and now() >= r.asked_at + make_interval(mins => r.sounded) then
      update public.shared_items set sounded = sounded + 1 where id = r.id;
      v_play := true;
    end if;
  end loop;
  -- Safe to sell first: the number is reached. An app order already asking has its own sound and message.
  for r in
    select x.kind, x.id, x.name, x.safe_asked_at, x.safe_sounded, coalesce(f.asking, false) and not exists (
        select 1 from public.bot_orders d, jsonb_array_elements(d.asks) a
        where d.source = 'page' and d.status = 'approval_wait' and a.value ->> 'kind' = x.kind and a.value ->> 'source_id' = x.id::text and a.value -> 'answer' = 'null'::jsonb) as open
    from (select 'dish' as kind, id, name_burmese as name, safe_asked_at, safe_sounded from public.menu_items where safe_count is not null or safe_asked_at is not null
          union all
          select 'shared', id, name_burmese, safe_asked_at, safe_sounded from public.shared_items where safe_count is not null or safe_asked_at is not null) x
    left join public.stock_safe() f on f.kind = x.kind and f.source_id = x.id
    order by x.kind, x.id
  loop
    if not r.open then
      continue when r.safe_asked_at is null;
      r.safe_asked_at := null; r.safe_sounded := 0;
    elsif r.safe_asked_at is null then
      r.safe_asked_at := now(); r.safe_sounded := 1;
      v_play := true;
      v_new := v_new || r.name;
    elsif r.safe_sounded < 3 and now() >= r.safe_asked_at + make_interval(mins => r.safe_sounded) then
      r.safe_sounded := r.safe_sounded + 1;
      v_play := true;
    else
      continue;
    end if;
    if r.kind = 'dish' then
      update public.menu_items set safe_asked_at = r.safe_asked_at, safe_sounded = r.safe_sounded where id = r.id;
    else
      update public.shared_items set safe_asked_at = r.safe_asked_at, safe_sounded = r.safe_sounded where id = r.id;
    end if;
  end loop;
  if v_new <> '{}' then
    select decrypted_secret into v_url from vault.decrypted_secrets where name = 'project_url';
    select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'telegram_secret';
    if v_url is not null and v_secret is not null then
      perform net.http_post(
        url := v_url || '/functions/v1/messenger/event',
        headers := jsonb_build_object('Content-Type', 'application/json', 'x-telegram-secret', v_secret),
        body := jsonb_build_object('kind', 'stock_safe', 'names', v_new),
        timeout_milliseconds := 30000);
    end if;
  end if;
  if v_play then
    perform public.shop_sound('stock_check', 'Stock check');
  end if;
exception when others then
  raise warning 'stock_tick: %', sqlerrm;
end;
$function$;

CREATE OR REPLACE FUNCTION public.shared_items_uncount()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  new.stock_count := null; new.stock_set_at := null; new.cook_at := null; new.cook_until := null;
  new.no_more := false; new.asked_at := null; new.sounded := 0;
  new.safe_base := 0; new.safe_asked_at := null; new.safe_sounded := 0;
  return new;
end;
$function$;

CREATE OR REPLACE FUNCTION public.menu_items_uncount()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
begin
  new.stock_count := null; new.stock_set_at := null;
  new.safe_base := 0; new.safe_asked_at := null; new.safe_sounded := 0;
  return new;
end;
$function$;

-- The 7:00 reset starts every safe number from zero.
select cron.schedule('safe-to-sell-reset', '0 0 * * *', $$
  update public.menu_items set safe_base = 0, safe_asked_at = null, safe_sounded = 0 where safe_base <> 0 or safe_asked_at is not null;
  update public.shared_items set safe_base = 0, safe_asked_at = null, safe_sounded = 0 where safe_base <> 0 or safe_asked_at is not null;
$$);
