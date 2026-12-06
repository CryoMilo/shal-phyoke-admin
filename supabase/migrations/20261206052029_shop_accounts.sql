-- Step 2, migration 4: PIN sign-in accounts for staff and shared devices.
-- Each row is one auth user. Only the service role (the staff-login / staff-accounts Edge Functions) writes here;
-- admins can read it to manage accounts. The PIN itself is never stored: the auth password is
-- HMAC(PIN_PEPPER, user_id:pin), so the raw PIN cannot be used against Supabase Auth directly.

create table public.shop_accounts (
  id uuid primary key references auth.users (id) on delete cascade,
  username text not null unique check (username ~ '^[a-z0-9._-]{3,20}$'),
  kind text not null check (kind in ('staff', 'device')),
  employee_id uuid unique references public.employees (id) on delete set null,
  allowed_modules text[] not null default '{}',
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  last_login_at timestamptz,
  created_at timestamptz not null default now(),
  constraint shop_accounts_device_modules check (
    kind = 'staff' or (allowed_modules <@ array['pos', 'menu'] and cardinality(allowed_modules) > 0)
  )
);

alter table public.shop_accounts enable row level security;
revoke all on public.shop_accounts from anon, authenticated;
grant select on public.shop_accounts to authenticated;
create policy "shop_accounts: admin select" on public.shop_accounts
  for select to authenticated using ((select public.is_admin()));

-- Starting PIN for staff = birthday as DDMMYY.
alter table public.employees add column birth_date date;

-- One wrong PIN, counted atomically. The 5th wrong PIN locks the account for 15 minutes and resets the count.
create function public.shop_account_failed(account_id uuid)
returns table (failed_attempts integer, locked_until timestamptz)
language sql volatile security invoker set search_path = '' as $$
  update public.shop_accounts a
     set failed_attempts = case when a.failed_attempts + 1 >= 5 then 0 else a.failed_attempts + 1 end,
         locked_until    = case when a.failed_attempts + 1 >= 5 then now() + interval '15 minutes' else a.locked_until end
   where a.id = account_id
  returning a.failed_attempts, a.locked_until
$$;
revoke execute on function public.shop_account_failed(uuid) from public, anon, authenticated;
grant execute on function public.shop_account_failed(uuid) to service_role;
