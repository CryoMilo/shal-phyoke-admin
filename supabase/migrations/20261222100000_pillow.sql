-- Pillow, the Messenger bot (docs/overhaul/2026-12-21-messenger-pillow-plan.md, case book 2026-12-21-messenger-case-book.md):
-- how the customer pays (COD only for the nearby list), add-on orders, feedback, the reply language,
-- a log of what Pillow does, the daily numbers for the admin page, and the on/off setting.

alter table public.bot_orders
  add column pay text not null default 'promptpay' check (pay in ('promptpay', 'truemoney', 'cod')),
  add column addon_to uuid references public.orders (id),
  add column feedback text check (feedback in ('up', 'down')),
  add column lang text not null default 'my' check (lang in ('my', 'en'));
create index bot_orders_addon_to_idx on public.bot_orders (addon_to);

-- One row per thing Pillow does. Service role only: the admin page reads it through pillow_day().
create table public.bot_events (
  id bigint generated always as identity primary key,
  psid text not null,
  draft_id uuid references public.bot_orders (id) on delete set null,
  kind text not null check (kind in ('reply', 'handover', 'placed', 'feedback', 'gemini', 'off', 'error')),
  reason text,
  hands_free boolean,
  tokens_in int,
  tokens_out int,
  created_at timestamptz not null default now()
);
create index bot_events_created_at_idx on public.bot_events (created_at);
create index bot_events_draft_id_idx on public.bot_events (draft_id);
alter table public.bot_events enable row level security;
revoke all on public.bot_events from anon, authenticated;

-- Place the POS order for a draft. v2: COD orders are unpaid with "COD" in the General Note; add-ons carry no
-- delivery fee and a note pointing at the first order, which an admin then combines in the POS.
create or replace function public.bot_place_order(p_draft uuid)
returns jsonb
language plpgsql
security definer
set search_path to ''
as $$
declare
  d public.bot_orders;
  v_customer uuid;
  v_order public.orders;
  v_token text;
  v_first text;
  v_note text;
begin
  select * into d from public.bot_orders where id = p_draft for update;
  if d.id is null then
    raise exception 'draft not found' using errcode = 'P0002';
  end if;
  select order_number into v_first from public.orders where id = d.addon_to;

  if d.order_id is null then
    select id into v_customer from public.customers where messenger_psid = d.psid;
    if v_customer is null then
      begin
        insert into public.customers (name, delivery_address, messenger_psid, messenger_name)
        values (coalesce(nullif(trim(d.messenger_name), ''), 'Messenger customer'), nullif(trim(d.address), ''), d.psid, d.messenger_name)
        returning id into v_customer;
      exception when unique_violation then
        -- Someone else already has this name and address (two "Aye Aye"s picking up): tell them apart by the chat.
        insert into public.customers (name, delivery_address, messenger_psid, messenger_name)
        values (coalesce(nullif(trim(d.messenger_name), ''), 'Messenger customer') || ' ' || right(d.psid, 4), nullif(trim(d.address), ''), d.psid, d.messenger_name)
        returning id into v_customer;
      end;
    end if;

    insert into public.orders (order_number, client_request_id, order_type, payment_status, payment_method, created_by_name)
    values ('pending', d.id, case when d.fulfilment = 'delivery' then 'delivery' else 'takeaway' end::public.order_type,
            case when d.pay = 'cod' then 'unpaid' else 'paid' end::public.payment_status,
            case when d.pay = 'cod' then null else 'qr' end::public.payment_method, 'Messenger bot')
    on conflict (client_request_id) do nothing
    returning * into v_order;
    if v_order.id is null then
      select * into v_order from public.orders where client_request_id = d.id;
    else
      perform public.apply_order_fields(v_order.id, jsonb_build_object(
        'customer', jsonb_build_object('id', v_customer,
          'name', coalesce(nullif(trim(d.messenger_name), ''), 'Messenger customer'),
          'delivery_address', case when d.fulfilment = 'delivery' then d.address end)));
      perform public.write_order_lines(v_order.id, jsonb_build_object('lines', d.items,
        'delivery_fee', case when d.addon_to is not null then 0 else coalesce(d.fee, 0) end));
      v_note := nullif(concat_ws(' · ', case when d.pay = 'cod' then 'COD' end,
                                         case when v_first is not null then 'Add to #' || v_first end), '');
      if v_note is not null then
        update public.orders set notes = v_note where id = v_order.id returning * into v_order;
      end if;
      perform public.enqueue_kitchen_ticket(v_order.id, false);
    end if;
    update public.bot_orders set order_id = v_order.id, status = 'placed', updated_at = now() where id = d.id;
  else
    select * into v_order from public.orders where id = d.order_id;
  end if;

  insert into public.order_links (order_id) values (v_order.id) on conflict (order_id) do nothing;
  select token into v_token from public.order_links where order_id = v_order.id;
  return jsonb_build_object('order_id', v_order.id, 'order_number', v_order.order_number, 'token', v_token,
                            'addon_to_number', v_first);
end;
$$;
revoke execute on function public.bot_place_order(uuid) from public, anon, authenticated;
grant execute on function public.bot_place_order(uuid) to service_role;

-- The admin page's numbers for one Bangkok day.
create function public.pillow_day(p_day date)
returns jsonb
language plpgsql
stable
security definer
set search_path to ''
as $$
declare
  v jsonb;
begin
  if not public.is_admin() then
    raise exception 'only admins can read Pillow''s numbers' using errcode = '42501';
  end if;
  with e as (
    select * from public.bot_events
    where created_at >= (p_day::timestamp at time zone 'Asia/Bangkok')
      and created_at < ((p_day + 1)::timestamp at time zone 'Asia/Bangkok')
  )
  select jsonb_build_object(
    'chats', (select count(distinct psid) from e where kind in ('reply', 'handover')),
    'replies', (select count(*) from e where kind = 'reply'),
    'placed', (select count(*) from e where kind = 'placed'),
    'hands_free', (select count(*) from e where kind = 'placed' and hands_free),
    'handovers', coalesce((select jsonb_object_agg(reason, n) from (select coalesce(reason, 'unclear') reason, count(*) n from e where kind = 'handover' group by 1) h), '{}'::jsonb),
    'feedback_up', (select count(*) from e where kind = 'feedback' and reason = 'up'),
    'feedback_down', (select count(*) from e where kind = 'feedback' and reason = 'down'),
    'tokens_in', (select coalesce(sum(tokens_in), 0) from e),
    'tokens_out', (select coalesce(sum(tokens_out), 0) from e))
  into v;
  return v;
end;
$$;
revoke execute on function public.pillow_day(date) from public, anon;
grant execute on function public.pillow_day(date) to authenticated;

insert into public.app_settings (key, value)
values ('pillow', '{"enabled": true, "menuLinks": {"day": "", "night": ""}}')
on conflict (key) do nothing;

-- The PromptPay and TrueMoney QR images (promptpay.jpg, truemoney.jpg). Private: only the bot reads them.
insert into storage.buckets (id, name, public) values ('pillow', 'pillow', false) on conflict (id) do nothing;
