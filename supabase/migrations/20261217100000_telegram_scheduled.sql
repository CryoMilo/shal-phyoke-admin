-- Scheduled bot messages (2026-12-17): admins add a row in the Supabase table editor; a cron job sends it when due.
-- send_at is a timestamptz: type it with the Bangkok offset, e.g. 2026-12-17 09:00+07.
create table public.telegram_scheduled (
  id bigint generated always as identity primary key,
  bot text not null check (bot in ('latte', 'cocoa', 'mint', 'wobble')),
  chat text not null check (chat in ('admin', 'staff')),
  text text not null check (length(text) between 1 and 4000),
  send_at timestamptz not null,
  sent_at timestamptz,
  created_at timestamptz not null default now()
);
create index telegram_scheduled_due on public.telegram_scheduled (send_at) where sent_at is null;
alter table public.telegram_scheduled enable row level security;
revoke all on public.telegram_scheduled from public, anon, authenticated;

-- Sends what is due once. A message missed by more than an hour (cron or Telegram down) is left unsent, not sent late.
create function public.telegram_scheduled_send() returns void
language plpgsql security definer set search_path = '' as $$
declare
  r record;
begin
  for r in
    update public.telegram_scheduled set sent_at = now()
    where sent_at is null and send_at <= now() and send_at > now() - interval '1 hour'
    returning bot, chat, text
  loop
    perform public.telegram_post('scheduled', null, jsonb_build_object('bot', r.bot, 'chat', r.chat, 'text', r.text));
  end loop;
end;
$$;
revoke execute on function public.telegram_scheduled_send() from public, anon, authenticated;

select cron.schedule('telegram-scheduled', '* * * * *', 'select public.telegram_scheduled_send()');
