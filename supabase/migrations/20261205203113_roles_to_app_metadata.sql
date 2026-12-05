-- Step 2, migration 3: roles come from app_metadata (only the service role can write it),
-- never from user_metadata (every user can edit their own).
-- Existing sessions keep their old JWT until it refreshes (≤ 1 hour): sign every device out and in
-- after this runs (see docs/overhaul/step2-runbook.md).

-- Copy today's roles across. Production has 2 users: one admin, one staff.
update auth.users
   set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb)
                           || jsonb_build_object('role', raw_user_meta_data ->> 'role')
 where raw_user_meta_data ->> 'role' in ('admin', 'staff')
   and coalesce(raw_app_meta_data ->> 'role', '') = '';

create or replace function public.jwt_role() returns text
language sql stable security invoker set search_path = '' as $$
  select coalesce(auth.jwt() -> 'app_metadata' ->> 'role', '')
$$;
