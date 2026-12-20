-- Pillow setup (Damian, 2026-12-20): payment ways admins manage from the Pillow page, KPay paid with an
-- admin-sent kyat amount, and the Gemini key kept in Vault (write-only from the panel).

-- How a draft pays: KPay joins, and the way the customer asked for (QR, bank account, phone number).
alter table public.bot_orders drop constraint bot_orders_pay_check;
alter table public.bot_orders
  add constraint bot_orders_pay_check check (pay in ('promptpay', 'truemoney', 'kpay', 'cod')),
  add column pay_way text check (pay_way in ('qr', 'account', 'phone'));

-- One row per way to pay. PromptPay: QR, account, phone. TrueMoney: QR, phone. KPay: account, QR.
-- The default is what Pillow sends when a customer names the method but not the way; the PromptPay QR goes to everyone.
create table public.payment_ways (
  id uuid primary key default gen_random_uuid(),
  method text not null check (method in ('promptpay', 'truemoney', 'kpay')),
  kind text not null check (kind in ('qr', 'account', 'phone')),
  bank text,
  name text,
  number text,
  image_path text,
  is_default boolean not null default false,
  enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (method, kind),
  check ((method, kind) not in (('truemoney', 'account'), ('kpay', 'phone')))
);
create unique index payment_ways_one_default on public.payment_ways (method) where is_default;
alter table public.payment_ways enable row level security;
revoke all on public.payment_ways from anon;
create policy "payment_ways: admin all" on public.payment_ways for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- QR images: admins upload and replace them under qr/ in the private "pillow" bucket; the bot reads with the service role.
create policy "pillow qr: admin all" on storage.objects for all to authenticated
  using (bucket_id = 'pillow' and (select public.is_admin()))
  with check (bucket_id = 'pillow' and (select public.is_admin()));

-- The Gemini key: admins replace it; nobody reads it back through the API except the bot (service role).
-- Settings keep only its last 4 characters, when and by whom.
create function public.pillow_set_gemini_key(p_key text)
returns void
language plpgsql
security definer
set search_path to ''
as $$
declare
  v_id uuid;
  v_key text := trim(p_key);
begin
  if not public.is_admin() then
    raise exception 'only admins can set the Gemini key' using errcode = '42501';
  end if;
  if length(v_key) < 20 then
    raise exception 'that does not look like a Gemini key' using errcode = '22023';
  end if;
  select id into v_id from vault.secrets where name = 'pillow_gemini_key';
  if v_id is null then
    perform vault.create_secret(v_key, 'pillow_gemini_key', 'Gemini API key Pillow uses');
  else
    perform vault.update_secret(v_id, v_key);
  end if;
  insert into public.app_settings (key, value, updated_at)
  values ('pillow_key', jsonb_build_object('last4', right(v_key, 4), 'at', now(),
    'by', coalesce(auth.jwt() -> 'user_metadata' ->> 'full_name', auth.jwt() ->> 'email')), now())
  on conflict (key) do update set value = excluded.value, updated_at = excluded.updated_at;
end;
$$;
revoke all on function public.pillow_set_gemini_key(text) from public, anon;
grant execute on function public.pillow_set_gemini_key(text) to authenticated;

create function public.pillow_gemini_key()
returns text
language sql
stable
security definer
set search_path to ''
as $$ select decrypted_secret from vault.decrypted_secrets where name = 'pillow_gemini_key' $$;
revoke all on function public.pillow_gemini_key() from public, anon, authenticated;
grant execute on function public.pillow_gemini_key() to service_role;
