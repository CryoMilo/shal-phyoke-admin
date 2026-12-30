-- pg_cron never clears its own history: five jobs a minute add about 7,500 rows a day. Every night at 03:30 Bangkok, 7 days stay.
select cron.schedule('purge-old-cron-history', '30 20 * * *', $$delete from cron.job_run_details where start_time < now() - interval '7 days'$$);
