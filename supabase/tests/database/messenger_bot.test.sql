-- Messenger bot: its chat log is for the server function only (service role), never the app or the public.
begin;
create extension if not exists pgtap with schema extensions;
select plan(6);

select has_table('public', 'bot_messages', 'the bot keeps its chats in bot_messages');
select ok((select relrowsecurity from pg_class where oid = 'public.bot_messages'::regclass), 'row level security is on');
select is((select count(*)::int from pg_policies where tablename = 'bot_messages'), 0, 'no policies: only the service role reads or writes it');

insert into public.bot_messages (psid, role, mid, text) values ('U1', 'customer', 'm1', 'hi');
select throws_ok($$ insert into public.bot_messages (psid, role, mid, text) values ('U1', 'customer', 'm1', 'hi') $$, '23505', null,
  'the same Meta message id cannot be stored twice (Meta retries)');
select throws_ok($$ insert into public.bot_messages (psid, role, text) values ('U1', 'robot', 'x') $$, '23514', null,
  'role is customer, bot or human');

set local role anon;
select throws_ok($$ select * from public.bot_messages $$, '42501', null, 'the public cannot read it');

select * from finish();
rollback;
