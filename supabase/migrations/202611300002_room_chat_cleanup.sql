-- Supabase pg_cron runs as the migration owner. No client permission is added.
begin;
create extension if not exists pg_cron;
select cron.schedule('purge-expired-room-messages', '* * * * *', 'select public.purge_expired_room_messages();');
commit;
