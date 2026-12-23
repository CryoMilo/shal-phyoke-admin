-- Old greeting pictures (Damian, 2026-12-23): files under order-page/greeting/ that the setting no longer uses
-- are due 7 days after the setting last changed; the current one never is.
begin;
create extension if not exists pgtap with schema extensions;
select plan(4);

insert into storage.objects (bucket_id, name, created_at) values
  ('order-page', 'greeting/old.jpg', now() - interval '30 days'),
  ('order-page', 'greeting/now.jpg', now() - interval '30 days'),
  ('order-page', 'greeting/fresh.jpg', now() - interval '1 day'),
  ('order-page', 'home/banner.jpg', now() - interval '30 days');
insert into public.app_settings (key, value) values ('pillow', '{}')
  on conflict (key) do nothing;

update public.app_settings set value = value || jsonb_build_object('greeting', jsonb_build_object('path', 'greeting/now.jpg', 'on', true, 'at', now() - interval '2 days')) where key = 'pillow';
select is_empty($$ select name from public.due_greeting_files() $$, 'nothing is due within 7 days of a change');

update public.app_settings set value = value || jsonb_build_object('greeting', jsonb_build_object('path', 'greeting/now.jpg', 'on', true, 'at', now() - interval '8 days')) where key = 'pillow';
select results_eq($$ select name from public.due_greeting_files() order by name $$, $$ values ('greeting/old.jpg') $$,
  'a week after the change the old one is due; the current one, a fresh upload and other folders are not');

update public.app_settings set value = value || jsonb_build_object('greeting', jsonb_build_object('path', null, 'on', false, 'at', now() - interval '8 days')) where key = 'pillow';
select results_eq($$ select name from public.due_greeting_files() order by name $$, $$ values ('greeting/now.jpg'), ('greeting/old.jpg') $$,
  'a removed picture is due too');

set local role authenticated;
select throws_ok($$ select public.due_greeting_files() $$, '42501', null, 'only the clean-up job can list them');

select * from finish();
rollback;
