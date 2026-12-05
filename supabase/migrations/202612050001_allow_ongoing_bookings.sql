-- Preserve existing locking, capacity, ownership and conflict checks.
-- Reservations remain intact on disconnect; only the booking cutoff changes.
begin;
do $$
declare definition text;
begin
  select pg_get_functiondef('public.book_session(uuid,bigint[])'::regprocedure) into definition;
  if position('v_session.starts_at <= clock_timestamp()' in definition) > 0 then
    definition := replace(definition, 'v_session.starts_at <= clock_timestamp()', 'v_session.ends_at <= clock_timestamp()');
    execute definition;
  elsif position('v_session.ends_at <= clock_timestamp()' in definition) = 0 then
    raise exception 'Unexpected book_session time guard; inspect before applying';
  end if;
end $$;
create or replace function public.list_available_sessions()
returns table(id uuid, title text, starts_at timestamptz, ends_at timestamptz, capacity integer, booked_count bigint)
language sql stable security definer set search_path = '' as $$
  select s.id, s.title, s.starts_at, s.ends_at, s.capacity, count(b.id)
  from public.sessions s left join public.bookings b on b.session_id = s.id
  where s.is_published and s.ends_at > now()
  group by s.id order by s.starts_at;
$$;
commit;
