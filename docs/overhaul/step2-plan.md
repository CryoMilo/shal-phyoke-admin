# Step 2: security and staff accounts, implementation plan

> **For agentic workers:** run this with superpowers:executing-plans (native). Steps use `- [ ]`.

**Goal:** close public access and blanket policies, move roles to `app_metadata`, and add PIN accounts for staff and devices. Everything runs on the local stack only.

**Architecture:**
- **Four ordered migrations**, each one revertible:
  1. close anon access
  2. a policy matrix built on role helpers
  3. switch the helpers to `app_metadata`
  4. shop accounts
- **Two Edge Functions:**
  - `staff-login` is public; it handles the lockout.
  - `staff-accounts` is for admins, plus change-own-PIN.
- **Frontend:** reads the role from `app_metadata`, signs in with a PIN, and adds admin screens for accounts.

**Tech stack:**
- Supabase CLI 2.111: local stack, pgTAP through `supabase test db`, and the Deno edge runtime
- supabase-js v2
- React and Vite
- vitest

**Spec:** `step2-security-accounts-outline.md`, plus Damian's answers in PLAN.md ("Step 2 decisions").

## Global constraints

**print-bridge**
- `print_jobs` columns and status values do not change.
- Both bridges use the service-role key, so RLS doesn't apply to them.
- The app only INSERTs into `print_jobs` (`printerService.js:43`, no `.select()`).

**Sign-in**
- PIN: exactly 6 digits.
- Lockout: 5 wrong PINs lock the account for 15 minutes. Only an admin can unlock it early.
- No public sign-up: `[auth] enable_signup = false` locally. In production, Damian flips it in the dashboard.

**Roles**
- Never read a role from `user_metadata`.
- `app_metadata.role` is one of `admin`, `staff` or `device`.
- A device account also carries `app_metadata.allowed_modules` ⊆ `["pos","menu"]`.

**Removed features**
- bonus, procurement, inventory, daily cash, additional income and QR get staff/admin-only policies.
- They get no anon access and are not polished.

**Production**
- Nothing is applied to production. Rollout follows the runbook at Damian's go, inside the window (after 22:00 Mon–Sat, any time Sunday).

## Access matrix (what migration 2 creates)

Helpers, all `stable`, `security invoker`, with `set search_path = ''`:
- `is_admin()` → role = admin
- `is_staff()` → role in (staff, admin), the same meaning as today
- `can_use(module text)` → `is_staff()` or (role = device and `allowed_modules ? module`)

| Tables | anon | `can_use('pos')` | `can_use('menu')` | `is_staff()` | `is_admin()` |
|---|---|---|---|---|---|
| orders, customers, monthly_sales, delivery_trips, delivery_pager_jobs | – | select/insert/update (+ delete on delivery_trips) | | (same) | all |
| print_jobs | – | insert | | insert | insert |
| menu_items, menu_item_extras, quick_notes | – | select | all | all | all |
| app_settings | – | select | select | select | all |
| employees | – | select (trip assignment needs names) | | select | all |
| daily_expenses, employee_absences | – | | | all | all |
| monthly_overheads, bonus_config, employee_bonus_log, additional_income | – | | | select (bonus only) | all |
| daily_cash, inventory/procurement/recipe tables, vendors, market_list, measurement_units | – | | | all | all |
| order_requests, table_sessions (QR, being removed) | – | | | select/update | all |
| shop_accounts (migration 4) | – | | | | select |

Functions:
- `search_customers`, `get_customer_dashboard_overview`, `calculate_monthly_employee_bonuses` become **SECURITY INVOKER**, so RLS decides who gets what.
- EXECUTE is revoked from anon and public on every app function. Default privileges are revoked for future functions.
- `set search_path` on the definer functions that remain (the triggers).

Storage:
- The allow-all `menu_items` policies are replaced by: write if `can_use('menu')`. Reads still work because the bucket is public.
- `payment-slips` becomes private, and its anon policies are dropped.

Cron:
- Unschedule `daily-order-maintenance` and `purge-expired-payment-slips`.
- Add `purge-old-print-jobs`, daily at 03:00 Bangkok, which deletes `done`/`failed` print jobs older than 7 days.

## Review focus

1. **A staff member still holds a JWT from before migration 3** (old `app_metadata` with no role), so every query returns empty. Expected: they sign in again. The runbook says to deploy when the shop is closed and to sign out all devices.
2. **Guessing PINs straight against GoTrue with the made-up email.** Expected: it fails, because the password is HMAC(pepper, user_id:pin). There is a test for this.
3. **A locked account sends the correct PIN.** Expected: still refused until `locked_until` passes or an admin unlocks it. There is a test for this.
4. **A device account calls an admin action or an admin-only table.** Expected: 403 or empty. There is a test for this.
5. **Deleting an employee whose `delivery_trips` reference them.** Expected: the employee delete fails first and the account is kept, so there is no half-deleted state. There is a test for this.

---

### Task 1: Baseline mirrors production storage and cron
**Files:** modify `supabase/migrations/20261205000000_remote_baseline.sql` (append) and `supabase/seed.sql` (remove buckets and the local policy).
- [ ] Append to the baseline: the 3 buckets, the 6 production storage policies and the 3 `cron.schedule` calls, exactly as in `snapshots/2026-12-06-platform.sql`. The baseline is never re-run in production; it gets marked applied there with `migration repair`.
- [ ] `supabase db reset`. Expect `storage.buckets` = 3, `cron.job` = 3 and the allow-all policies present.

### Task 2: RLS test harness (pgTAP), written first so it fails
**Files:** create `supabase/tests/database/access.test.sql`.
- [ ] Helper: `set local role anon|authenticated` plus `set local request.jwt.claims` with `app_metadata` for admin, staff, device-pos and device-menu.
- [ ] Assertions:
  - anon: 0 rows, or a permission error, on customers, print_jobs, orders, order_requests, menu_items and employees. Anon can't call `search_customers` or `calculate_monthly_employee_bonuses`.
  - a role-less authenticated user (only `user_metadata.role=admin`) can see nothing.
  - device-pos: can insert orders and print_jobs, can read menu_items, and is refused a write to menu_items, monthly_overheads and employees.
  - device-menu: can update menu_items, can't select orders.
  - staff: can use daily_expenses, can't write monthly_overheads or employees.
  - admin: can write employees and app_settings.
  - `print_jobs` select by staff returns 0 rows (insert-only).
- [ ] `supabase test db`. Expect failures: today anon can read customers, and so on.

### Task 3: Migration 1, close anon access
**Files:** `supabase migration new close_anon_access`
- [ ] Drop these policies:
  - customers "Allow anon read/write…"
  - print_jobs "Allow select"/"Allow update"
  - orders `qr_*`
  - order_requests "Public users…" (×3)
  - table_sessions `qr_*`
  - menu "Allow public to view menu_items", `public_read_menu` and `public_read_menu_extras`
- [ ] Revoke EXECUTE on every function in `public` from anon and public. Grant it back to authenticated on the 3 RPCs and the helpers. Alter default privileges.
- [ ] Make the three RPCs SECURITY INVOKER. Set `search_path = public, pg_temp` on the remaining definer functions.
- [ ] Reset and run the tests. Expect the anon assertions to pass.

### Task 4: Migration 2, the role-based policy matrix
**Files:** `supabase migration new role_based_policies`
- [ ] `create or replace` `is_admin`, `is_staff` and a new `can_use(text)`, still reading `user_metadata` for now (migration 3 switches them).
- [ ] Drop every remaining `public` policy and recreate the matrix above, one block per table. Policy names follow `<table>: <who> <cmd>`.
- [ ] Enable RLS on delivery_trips and delivery_pager_jobs.
- [ ] Storage: drop the `allow-all 1xgod7k_*` policies and the payment-slip policies; set payment-slips `public = false`; create the menu_items write policy.
- [ ] Cron: unschedule the 2 failing jobs; schedule `purge-old-print-jobs` at `0 20 * * *` (UTC = 03:00 Bangkok).
- [ ] Reset and run the tests. Everything should pass except the "role-less user" case.

### Task 5: Migration 3, roles to `app_metadata`
**Files:** `supabase migration new roles_to_app_metadata`; `src/contexts/AuthContext.jsx`, `src/pages/Login.jsx`; create `src/utils/roles.js` and `src/utils/__tests__/roles.test.js`.
- [ ] Backfill: copy `raw_user_meta_data->>'role'` into `raw_app_meta_data.role` where it is admin or staff.
- [ ] Helpers read `auth.jwt()->'app_metadata'`.
- [ ] `roles.js`:
  - `roleOf(user) → {role, modules}`
  - `MODULE_PATHS = {pos:['/orders'], menu:['/regular-menu','/combo-manager']}`
  - `allowedPathsFor(role, modules, permissions)`
- [ ] Vitest cases:
  - `user_metadata` alone gives role null.
  - a device with `["menu"]` gets only the menu paths.
- [ ] AuthContext and Login use `roleOf`. The Sidebar uses `allowedPathsFor`.
- [ ] Update the seed users: role in `app_metadata` only, removed from `user_metadata`.
- [ ] Reset, then run the db tests and vitest. All pass.

### Task 6: Migration 4, shop accounts plus the Edge Functions
**Files:**
- `supabase migration new shop_accounts`
- `supabase/functions/_shared/pin.ts`, `supabase/functions/staff-login/index.ts`, `supabase/functions/staff-accounts/index.ts`
- `supabase/config.toml`, `supabase/functions/.env` (local, gitignored)
- `supabase/tests/accounts.e2e.mjs`

**The table, `shop_accounts`:**
- `id uuid pk references auth.users on delete cascade`
- `username text unique, check ^[a-z0-9._-]{3,20}$`
- `kind text check in (staff, device)`
- `employee_id uuid unique references employees on delete set null`
- `allowed_modules text[] default {}`
- `failed_attempts int default 0`, `locked_until timestamptz`, `last_login_at timestamptz`, `created_at`
- RLS: admin select only. No policies for writes, so only the service role writes.
- Also add `employees.birth_date date`.

**`pin.ts`:**
- `derivePassword(userId, pin) = base64url(HMAC-SHA256(PIN_PEPPER, userId + ':' + pin))`
- `emailFor(username) = username + '@pin.shalphyoke.invalid'`
- `isPin(s) = /^\d{6}$/`
- `pinFromBirthDate(date) = DDMMYY`

**`staff-login`** (`verify_jwt = false`). It takes `{username, pin}`:
- unknown or archived username → 401 "Wrong username or PIN"
- account locked → 423 `{locked_until}`
- otherwise sign in with the derived password:
  - on failure: `failed_attempts++`; at 5, set `locked_until = now() + 15 min` and reset the counter to 0, then return 401
  - on success: set `failed_attempts = 0`, record `last_login_at`, return `{access_token, refresh_token}`

**`staff-accounts`** (JWT required). The caller is resolved through `auth.getUser(jwt)`:
- Admin actions:
  - `create_employee {employee, username, pin?}`: the PIN defaults to the one derived from the birth date. It inserts the employee, then the auth user and the shop account; if the auth step fails, it deletes the employee.
  - `create_device {username, pin, allowed_modules}`
  - `update_device {id, allowed_modules}`
  - `set_pin {id, pin}`
  - `unlock {id}`
  - `delete_account {id}`
  - `delete_employee {employee_id}`: deletes the employee row first (it fails cleanly on a foreign key), then the auth user.
  - `link_employee {employee_id, username, pin?}`, for the 7 existing employees.
- Any shop account: `change_own_pin {old_pin, new_pin}`.
- It writes `app_metadata`:
  - staff: `{role:'staff', employee_id}`
  - device: `{role:'device', allowed_modules}`

**`accounts.e2e.mjs`** (run with node against `http://127.0.0.1:54321`), in this order:
1. Admin creates a device account.
2. A PIN login works.
3. GoTrue's `/token` with the made-up email and the raw PIN fails.
4. 5 wrong PINs → 423; then the correct PIN → still 423.
5. Admin unlocks, and the login works.
6. The device calls `create_device` → 403.
7. `change_own_pin` works, and the old PIN then fails.
8. `create_employee` and a login as that employee work.
9. `delete_employee` on an employee with a trip → error, and the account still exists.
10. `delete_account` works.

Then the matching steps:
- [ ] Write the e2e script first. Run it and expect it to fail, since the functions don't exist yet.
- [ ] Write the migration and the functions. Run `supabase db reset`, then run the db tests and the e2e script. All pass.

### Task 7: Admin and staff UI
**Files:**
- `src/pages/Login.jsx`: PIN mode by default (username, plus a 6-digit PIN with `inputMode="numeric"`, `maxLength=6`); a toggle for "Admin email sign-in"
- `src/contexts/AuthContext.jsx`: `signInWithPin(username, pin)` → `functions.invoke('staff-login')` → `auth.setSession`
- `src/stores/accountStore.js`: wraps the `staff-accounts` actions and `from('shop_accounts').select()`
- `src/components/employees/EmployeeTab.jsx`:
  - username and birth-date fields on create
  - a sign-in status badge (none, active, locked)
  - Reset PIN, Unlock and Create sign-in (for existing employees)
- `src/stores/employeeStore.js`: create and delete go through `accountStore`
- `src/components/settings/DeviceAccounts.jsx`, rendered in `StaffAccessSettings.jsx`: list, create (username, PIN, module checkboxes), edit modules, reset PIN, unlock, delete
- `src/components/ChangePinModal.jsx`, opened from the Sidebar profile area for any PIN account

Steps:
- [ ] Run the app against the local stack (`npm run dev`).
- [ ] With Playwright: admin signs in by email, creates an employee with a sign-in and a device account with "pos" only; the device signs in by PIN and sees only Orders; the staff member changes their PIN.
- [ ] Lint, test and build pass.

### Task 8: Docs, runbook, commit and push
- [ ] Add `step2-runbook.md`: ordered production steps, how to verify each, how to roll back, and what Damian does.
- [ ] Update LOG.md and CONVERSATION.md.
- [ ] Commit per task (done as I go) and push `feat/step2-security-accounts`.
