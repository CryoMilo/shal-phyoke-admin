-- Messenger bot, first working test: the chat log the messenger function keeps per customer (Page-scoped id).
-- Only the function (service role) touches it. mid is Meta's message id: unique, so a retried webhook is stored once.
create table public.bot_messages (
  id bigint generated always as identity primary key,
  psid text not null,
  role text not null check (role in ('customer', 'bot', 'human')),
  mid text unique,
  text text not null,
  tokens_in int,
  tokens_out int,
  created_at timestamptz not null default now()
);
create index bot_messages_psid_created_idx on public.bot_messages (psid, created_at desc);

alter table public.bot_messages enable row level security;
revoke all on public.bot_messages from anon, authenticated;
