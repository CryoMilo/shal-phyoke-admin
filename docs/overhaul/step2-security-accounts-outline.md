# Step 2 (Phase 1): security and staff accounts, outline for approval (2026-12-06)

**Status:** this is a draft for Damian to approve. Nothing is built yet.

After approval it becomes a full design, then a plan, then the work, done one migration at a time:
1. Each migration is tested with `supabase db reset` on the local stack.
2. Production gets it only after Damian's explicit OK for that migration.

## Why

**The holes are real today.**
- Anyone holding the public key can read and change customers' names, phones and addresses.
- Anyone holding it can also read and edit print jobs.
- Any signed-in user can make themselves an admin.

**Staff need their own sign-in.** Each order should then record who created it.

## Goals

1. Roles live where users can't edit them, and every policy checks them the same way.
2. Close anonymous (public key) access to personal data and to print jobs.
3. Staff sign in with a username + 6-digit PIN; shared tablets use device accounts limited to POS and Menu.
4. The database knows which account is calling (`auth.uid()`), ready for order attribution in Phase 3.

**Non-goals:** the order functions themselves (Phase 3), the UI redesign of pages (Phases 4–5), feature removal (Phase 2).

**Anti-goals (a failure even if it "works"):**
- **print-bridge stops printing.**
  - It uses the service-role key, which bypasses RLS, so the policy changes are safe for it.
  - Even so, a test print is required after every production change.
- **The shop gets locked out mid-service.** The existing admin logins must keep working throughout, and roles are switched in a way that can be rolled back.
- **A 6-digit PIN can be brute-forced.**

## What changes (in the order I'd ship it)

### 2a. Roles to `app_metadata` (database + `AuthContext` and `Login`)
- Copy each existing user's role into `app_metadata`. There are 2 auth users today.
- Rewrite `is_admin()` and `is_staff()` to read `app_metadata`. Add a `has_module(text)` helper for device accounts.
- Replace the 5 inline `user_metadata` policies with these helpers.
- `AuthContext.jsx:50` and `Login.jsx:28` read `app_metadata`.

### 2b. Close public and blanket access
| Today | Change |
|---|---|
| `customers`: anon read/write `USING (true)` | drop it; staff only |
| `print_jobs`: SELECT/UPDATE for **public** (anon too) | authenticated staff only (the bridges use the service role and are unaffected) |
| `order_requests` public select/update, `table_sessions` and `orders` anon policies (`qr_*`) | drop them (QR is being removed; until then, these are the portal's only path) |
| about 20 policies with `authenticated USING (true)` (employees, bonus, inventory, vendors, sales, expenses, menu writes) | role-checked: admin, staff or device with module |
| RLS off on `delivery_trips` and `delivery_pager_jobs` | enable it with staff policies |
| 8 SECURITY DEFINER functions callable by anon (bonus, customer search, dashboard…) | `REVOKE EXECUTE … FROM anon, public`, role check inside, `SET search_path` |
| view `menu_items_with_extras` (SECURITY DEFINER, unused) | drop it |
| storage: allow-all on `menu_items`, public `payment-slips` | `menu_items` writes for staff only; slips become private (they are QR-only and go with QR) |
| 2 failing cron jobs | drop `daily-order-maintenance`; fix or drop the slip purge; add a `print_jobs` cleanup (Damian's item 7) |

### 2c. Staff and device accounts
- **New columns:**
  - `employees.username` (unique)
  - `employees.auth_user_id` (unique)
  - `employees.archived_at` (soft delete)
- **Device accounts:** an auth user with no employee row. Its `app_metadata` is `{ account_type: "device", allowed_modules: ["pos","menu"] }`.
- **Edge Function `staff-accounts` (admin only, service role):**
  - create, rename, reset PIN, archive and delete the auth user together with its employee row
  - the same operations for device accounts
- **Edge Function `staff-login`:** see the approaches below.
- **Staff change their own PIN** through the function, which checks the old PIN first.

### Approaches for the PIN sign-in (pick one)
| | How | Trade-off |
|---|---|---|
| **A. Plain password** | A made-up email `<username>@staff.shalphyoke.local`, with the PIN as the Supabase password. The client signs in directly. | Least code. But Supabase limits failed sign-ins per IP address, not per account, so there is no per-account lockout. Anyone who knows a username can guess PINs from many devices. |
| **B. Login function + derived password (recommended)** | The client sends username + PIN to `staff-login`. The function: (1) checks a per-account failure counter and locks the account after 5 failures for 15 minutes; (2) derives the real password as HMAC(server secret, PIN); (3) signs in and returns the session. | A little more code, but real lockout. The derived password can't be found from the PIN, so the direct Supabase sign-in can't be used to get around the lockout. The function also records the last sign-in and failures. |
| C. Phone OTP | SMS codes | Costs money per SMS, and staff share phones. It doesn't fit. |

## Questions for Damian

1. **Sign-in approach:** B (recommended) or A?
2. **Lockout:** 5 wrong PINs → 15 minutes. Who can unlock early: an admin only, or also the person themselves after waiting?
3. **Sign-up:** turn off public sign-up in Supabase Auth, so accounts are created only by an admin through the function? (Recommended: yes.)
4. **Rollout timing:** which production changes can go live during opening hours, and which must wait until the shop is closed? 2a and 2b are quick.

## What I need from Damian before building

- Approval of this outline, with answers to 1–4. I then write the full design and the plan.
- Later, an explicit OK for each production migration.
