begin;
select plan(8);

-- Vault secrets so telegram_post queues requests.
select vault.create_secret('http://example.test', 'project_url');
select vault.create_secret('s3cret', 'telegram_secret');

insert into public.telegram_scheduled (bot, chat, text, send_at) values
  ('latte', 'staff', 'due now', now() - interval '1 minute'),
  ('wobble', 'staff', 'later', now() + interval '1 hour'),
  ('mint', 'admin', 'too old', now() - interval '2 hours');

select public.telegram_scheduled_send();

select is((select count(*)::int from net.http_request_queue where convert_from(body, 'utf8')::jsonb ->> 'kind' = 'scheduled'), 1, 'only the due message is sent');
select is((select convert_from(body, 'utf8')::jsonb -> 'extra' ->> 'text' from net.http_request_queue where convert_from(body, 'utf8')::jsonb ->> 'kind' = 'scheduled'), 'due now', 'with its text');
select isnt((select sent_at from public.telegram_scheduled where text = 'due now'), null, 'it is marked sent');
select is((select sent_at from public.telegram_scheduled where text = 'later'), null, 'a future message waits');
select is((select sent_at from public.telegram_scheduled where text = 'too old'), null, 'one missed by over an hour is not sent late');

select public.telegram_scheduled_send();
select is((select count(*)::int from net.http_request_queue where convert_from(body, 'utf8')::jsonb ->> 'kind' = 'scheduled'), 1, 'a sent message never goes twice');

select throws_ok($$insert into public.telegram_scheduled (bot, chat, text, send_at) values ('zippy', 'staff', 'x', now())$$, '23514', null, 'only the four bots');
select ok(not has_table_privilege('authenticated', 'public.telegram_scheduled', 'select'), 'the app cannot read or write it');

select * from finish();
rollback;
