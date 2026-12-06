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

-- The birthday is NOT stored: the admin types it once, it becomes the starting PIN, and the staff member
-- must change it at first sign-in (a stored birthday would be readable by other shop accounts).

-- Claim one PIN attempt atomically, before the PIN is checked, so parallel guesses can't exceed 5.
-- Returns the attempt number (1-5), or nothing if the account is locked or already at 5 in-flight attempts.
create function public.shop_account_attempt(account_id uuid)
returns integer
language sql volatile security invoker set search_path = '' as $$
  update public.shop_accounts a
     set failed_attempts = a.failed_attempts + 1
   where a.id = account_id
     and (a.locked_until is null or a.locked_until <= now())
     and a.failed_attempts < 5
  returning a.failed_attempts
$$;

-- After a wrong PIN on the 5th attempt: lock for 15 minutes and start counting again afterwards.
create function public.shop_account_lock(account_id uuid)
returns timestamptz
language sql volatile security invoker set search_path = '' as $$
  update public.shop_accounts a
     set failed_attempts = 0, locked_until = now() + interval '15 minutes'
   where a.id = account_id
  returning a.locked_until
$$;

-- Sign a user out everywhere (refresh tokens cascade). Their current access token expires within the JWT expiry.
create function public.revoke_user_sessions(target uuid)
returns void
language sql volatile security definer set search_path = '' as $$
  delete from auth.sessions where user_id = target
$$;

revoke execute on function public.shop_account_attempt(uuid), public.shop_account_lock(uuid), public.revoke_user_sessions(uuid)
  from public, anon, authenticated;
grant execute on function public.shop_account_attempt(uuid), public.shop_account_lock(uuid), public.revoke_user_sessions(uuid)
  to service_role;

-- A staff PIN set by an admin (e.g. the birthday) must be replaced before the account can do anything.
-- staff-accounts sets app_metadata.must_change_pin; until change_own_pin clears it, the account has no role,
-- so RLS returns nothing. Enforced here, not in the browser.
create or replace function public.jwt_role() returns text
language sql stable security invoker set search_path = '' as $$
  select case
    when coalesce((auth.jwt() -> 'app_metadata' ->> 'must_change_pin')::boolean, false) then ''
    else coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '')
  end
$$;
