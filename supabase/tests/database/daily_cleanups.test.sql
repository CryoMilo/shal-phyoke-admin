-- The morning reset brings shared items back too; Pillow's chat log is kept two months (Damian, 2026-12-20).
begin;
create extension if not exists pgtap with schema extensions;
select plan(3);

select ok((select command from cron.job where jobname = 'activate-menu-items-daily') ~ 'shared_items', 'the morning reset also brings shared items back');
select is((select schedule from cron.job where jobname = 'activate-menu-items-daily'), '0 0 * * *', 'still 07:00 Bangkok');
select ok((select command from cron.job where jobname = 'purge-old-pillow-chats') ~ '2 months', 'Pillow chats older than two months are deleted');

select * from finish();
rollback;
