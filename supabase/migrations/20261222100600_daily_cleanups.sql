-- Damian, 2026-12-20: shared items come back on each morning like dishes do, and Pillow's chat log
-- (customer names, addresses, orders) is kept two months.

-- 00:00 UTC = 07:00 Bangkok. Same job name, so this replaces the old command.
select cron.schedule('activate-menu-items-daily', '0 0 * * *', $$
  update public.menu_items set is_active = true where is_active = false and archived_at is null;
  update public.shared_items set in_stock = true, updated_at = now() where not in_stock;
$$);

-- 21:00 UTC = 04:00 Bangkok, while the shop is closed.
select cron.schedule('purge-old-pillow-chats', '0 21 * * *',
  $$delete from public.bot_messages where created_at < now() - interval '2 months'$$);
