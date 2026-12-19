-- Messenger bot, order flow test (docs/overhaul/2026-12-21-messenger-flow-test-design.md).
-- A draft order per chat, placed on the POS when an admin taps Paid; Delivered calls the bot back.

alter table public.customers
  add column messenger_psid text unique,
  add column messenger_name text;

create table public.bot_orders (
  id uuid primary key default gen_random_uuid(),
  psid text not null,
  status text not null default 'collecting'
    check (status in ('collecting', 'stock_wait', 'fee_wait', 'pay_wait', 'slip_wait', 'placed', 'delivered', 'handover')),
  messenger_name text,
  items jsonb not null default '[]',          -- [{menu_item_id, name, quantity, price, note}]
  fulfilment text check (fulfilment in ('delivery', 'pickup')),
  address text,
  fee numeric(10,2),
  stock_pending jsonb not null default '[]',  -- menu_item_ids still waiting for ✅/❌
  fee_message_id bigint,                      -- the Telegram question an admin can reply to with a price
  slip_url text,
  order_id uuid references public.orders(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create unique index bot_orders_one_open on public.bot_orders (psid) where status not in ('placed', 'delivered', 'handover');
create index bot_orders_order_id_idx on public.bot_orders (order_id);
alter table public.bot_orders enable row level security;
revoke all on public.bot_orders from anon, authenticated;

-- Place the POS order for a draft (the admin tapped Paid). Same building blocks as create_order; idempotent per draft.
create function public.bot_place_order(p_draft uuid)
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
begin
  select * into d from public.bot_orders where id = p_draft for update;
  if d.id is null then
    raise exception 'draft not found' using errcode = 'P0002';
  end if;

  if d.order_id is null then
    select id into v_customer from public.customers where messenger_psid = d.psid;
    if v_customer is null then
      insert into public.customers (name, delivery_address, messenger_psid, messenger_name)
      values (coalesce(nullif(trim(d.messenger_name), ''), 'Messenger customer'), nullif(trim(d.address), ''), d.psid, d.messenger_name)
      returning id into v_customer;
    end if;

    insert into public.orders (order_number, client_request_id, order_type, payment_status, payment_method, created_by_name)
    values ('pending', d.id, case when d.fulfilment = 'delivery' then 'delivery' else 'takeaway' end::public.order_type,
            'paid', 'qr', 'Messenger bot')
    on conflict (client_request_id) do nothing
    returning * into v_order;
    if v_order.id is null then
      select * into v_order from public.orders where client_request_id = d.id;
    else
      perform public.apply_order_fields(v_order.id, jsonb_build_object(
        'customer', jsonb_build_object('id', v_customer,
          'name', coalesce(nullif(trim(d.messenger_name), ''), 'Messenger customer'),
          'delivery_address', case when d.fulfilment = 'delivery' then d.address end)));
      perform public.write_order_lines(v_order.id, jsonb_build_object('lines', d.items, 'delivery_fee', coalesce(d.fee, 0)));
      perform public.enqueue_kitchen_ticket(v_order.id, false);
    end if;
    update public.bot_orders set order_id = v_order.id, status = 'placed', updated_at = now() where id = d.id;
  else
    select * into v_order from public.orders where id = d.order_id;
  end if;

  insert into public.order_links (order_id) values (v_order.id) on conflict (order_id) do nothing;
  select token into v_token from public.order_links where order_id = v_order.id;
  return jsonb_build_object('order_id', v_order.id, 'order_number', v_order.order_number, 'token', v_token);
end;
$$;
revoke execute on function public.bot_place_order(uuid) from public, anon, authenticated;
grant execute on function public.bot_place_order(uuid) to service_role;

-- Delivered: tell the bot, which tells the customer. Same vault secrets as telegram_post.
create function public.orders_messenger_delivered()
returns trigger
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_url text;
  v_secret text;
begin
  if old.delivered_at is not null or new.delivered_at is null
     or not exists (select 1 from public.bot_orders where order_id = new.id) then
    return null;
  end if;
  select decrypted_secret into v_url from vault.decrypted_secrets where name = 'project_url';
  select decrypted_secret into v_secret from vault.decrypted_secrets where name = 'telegram_secret';
  if v_url is null or v_secret is null then
    return null;
  end if;
  perform net.http_post(
    url := v_url || '/functions/v1/messenger/event',
    headers := jsonb_build_object('Content-Type', 'application/json', 'x-telegram-secret', v_secret),
    body := jsonb_build_object('kind', 'delivered', 'order_id', new.id),
    timeout_milliseconds := 30000);
  return null;
end;
$$;
create trigger orders_messenger_delivered after update of delivered_at on public.orders
  for each row execute function public.orders_messenger_delivered();
