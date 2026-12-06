# Step 2 production rollout: security + PIN accounts

Branch `feat/step2-security-accounts`. Project ref `wazdjgkqktpujssfnsht`.

**When:** after 22:00 Mon–Sat or any time Sunday (Asia/Bangkok), and only after Damian's explicit go.
**How long:** about 45 minutes, plus 15 minutes of checks.
**Who:**
- **Claude** runs the CLI steps once Damian says go.
- **Damian** does the dashboard, Netlify and on-device steps.

Nothing here touches the `print_jobs` columns. The print and pager bridges use the service key, which bypasses RLS, so they are unaffected.

## What changes for people

| Who | Before | After |
|---|---|---|
| Anyone with the public key | Could read/write customers, read print jobs and QR orders, and call bonus/customer functions | Nothing |
| Shop tablets / counter | Signed in with a shared email account | A device account (username + 6-digit PIN), limited to POS and/or Menu |
| Staff | Email account | Username + PIN. The starting PIN is their birthday (DDMMYY), and the app forces them to change it at first sign-in |
| Admin (Damian) | Email | Email (unchanged), via "Admin? Sign in with email" |
| Sign-up | Open to anyone | Off |

## 0. Before the window (Damian, any time)

1. **Dashboard → Authentication → Sign In / Providers → Email → Password requirements.** Set it to "No required characters". The PIN accounts use a 43-character random-looking password that may contain no symbol, so a character rule would block account creation.
2. **Netlify.** Confirm the site auto-deploys from `main`, and note the current production deploy so it can be restored ("Publish deploy").
3. **Decide the accounts.** List the device usernames (for example `counter-1`) and which modules each gets. List the staff who need a sign-in, with their birthdays.

## 1. Pre-checks (Claude, read-only)

```bash
supabase link --project-ref wazdjgkqktpujssfnsht
supabase migration list
```

- Expected: remote history is empty, or holds only entries we already know about. **Stop** if it shows anything unexpected.
- Run a backup dump into `exports/<date>/` (gitignored):
  ```bash
  supabase db dump -f exports/<date>/schema.sql
  supabase db dump --data-only -f exports/<date>/data.sql
  ```
- Check that the Pro daily backup from today exists: Dashboard → Database → Backups.

## 2. Edge Functions (Damian sets the secret, Claude deploys). Harmless on their own: nothing calls them yet.

```bash
# Damian: generate a 64-character random secret in your password manager, keep it there, then run:
supabase secrets set PIN_PEPPER=<the secret>
# Claude:
supabase functions deploy staff-login --no-verify-jwt
supabase functions deploy staff-accounts --no-verify-jwt
```

**Verify:** `POST /functions/v1/staff-login {"username":"nobody","pin":"123456"}` returns **401** "Wrong username or PIN". It returns 500 if the table is missing, which is expected before step 3. Rerun this check after step 3.

> Losing `PIN_PEPPER` means resetting every PIN (admin "Reset PIN"), which is why the copy lives in your password manager. Claude never sees it.

## 3. Database (Claude)

```bash
supabase migration repair --status applied 20261205000000   # the baseline IS production; never run it
supabase db push --dry-run                                  # must list exactly the 4 files below
supabase db push
```

The four migrations, in order:
1. `20261205202611_close_anon_access`
2. `20261205202939_role_based_policies`
3. `20261205203113_roles_to_app_metadata`
4. `20261206052029_shop_accounts`

**Verify (SQL editor or CLI):**

```sql
-- roles were copied into app_metadata (expect Damian = admin, the staff email = staff)
select email, raw_app_meta_data->>'role' as role from auth.users order by 1;
-- anon has no policies left
select count(*) from pg_policies where schemaname = 'public' and 'anon' = any(roles);   -- 0
-- print purge job is scheduled, the two failing jobs are gone
select jobname, schedule from cron.job order by 1;
```

If Damian's row does not say `admin`, set it (this is the only manual app_metadata edit):

```sql
update auth.users set raw_app_meta_data = raw_app_meta_data || '{"role":"admin"}' where email = '<damian's email>';
```

Check from outside with only the public key: `GET /rest/v1/customers?select=id` returns `[]`.

**What happens to the live (old) app between step 3 and step 5:** existing sessions keep working until their token refreshes (at most 1 hour). Afterwards the old app still works, because roles were copied. Do steps 4 and 5 straight after step 3.

## 4. Auth settings (Damian, dashboard)

- **Authentication → Sign In / Providers → "Allow new users to sign up": off.**
- **Verify:** `POST /auth/v1/signup` with any email returns an error.

## 5. Frontend (Damian merges; Netlify deploys)

1. Merge `feat/step2-security-accounts` into `main`: Claude opens the PR when asked. Netlify builds and deploys it.
2. **Verify:**
   - the login page shows the username + PIN form;
   - "Admin? Sign in with email" works for Damian;
   - Settings → Staff access shows "Device accounts".

## 6. Accounts and devices (Damian, in the app, as admin)

1. Settings → Staff access → **Device accounts → Add**: one per tablet or counter, with modules and a PIN.
2. Employees → each staff member → **Create sign-in**: their username and birthday. They change the PIN at first sign-in.
3. **On every shop device: sign out, then sign in** with its device account. This refreshes old tokens that lack app_metadata.

## 7. End-to-end check (Damian on the shop devices, Claude watching logs)

| Check | Expected |
|---|---|
| Device (POS only): sign in | Only Orders in the sidebar; any other URL returns to Orders |
| New order → send to kitchen | **Ticket prints**; the `print_jobs` row goes to done |
| Delivery order with a pager | The pager rings, as before |
| Staff: first sign-in with the birthday | Forced "Choose your own PIN"; after the change, pages load |
| 5 wrong PINs on a test device | Locked for 15 min; Admin → Unlock works |
| Admin: dashboard, expenses, bonuses | Load as before |
| Menu image upload (menu device or admin) | Works |

Claude checks the logs (API, Auth, Edge Functions) for 401/403/500 spikes for 15 minutes.

## Rollback

Choose the smallest step back:

- **Only PIN sign-in is broken:** Damian still signs in by email. Fix forward; there's no need to roll back the database.
- **The app is broken for the shop:**
  1. Netlify → Deploys → publish the deploy noted in step 0.
  2. Run `docs/overhaul/step2-rollback.sql` in the SQL editor, in one go. It is generated from the baseline and tested locally: after all four migrations plus this script, the `public` schema, storage policies, buckets and cron jobs match the baseline-only database exactly.
     - It also deletes the PIN auth users.
     - It survives a partly applied push.
  3. `supabase migration repair --status reverted 20261205202611 20261205202939 20261205203113 20261206052029`
  4. Sign every device out and back in with its old email account.
  5. Optional: `supabase functions delete staff-login staff-accounts`. Turn sign-up back on only if it was really needed.
- **The rollback does not undo:**
  - the role copied into app_metadata, which is harmless;
  - sign-up off, which is an Auth setting.
- **print_jobs:** no rows or columns are touched either way. The 7-day purge job is removed by the rollback.

## Known limits (decided or deferred)

- **Starting PIN = birthday (DDMMYY).** This was Damian's choice. A birthday is guessable, so the server forces a change at first sign-in: until then RLS shows that account nothing. An admin "Reset PIN" also forces a change for staff.
- **Auth rate limit.** All PIN sign-ins go through the Edge Function, so they share Supabase Auth's sign-in limit. If several devices sign in at the same moment and one gets "Sign-in is busy", it should wait a minute. Raise the limit under Auth → Rate limits if that happens.
- **Devices with POS can read full employee rows** (pay, address). Staff could already read them. This is deferred to the employee-page work (item 7): private columns move to an admin-only table.
- **print_jobs retention of 7 days** (done or failed jobs) was my call. Change the cron job if you want longer.
- **Deleting an employee with delivery trips is refused.** The production foreign key would silently delete their trips. Archiving comes with item 7.
- **Edge Function keys.** The functions use the default `SUPABASE_ANON_KEY` and `SUPABASE_SERVICE_ROLE_KEY` env. If the legacy JWT keys are ever disabled in the dashboard, these must move to the new secret and publishable keys before that.
