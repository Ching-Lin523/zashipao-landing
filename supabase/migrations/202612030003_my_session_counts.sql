begin;
create or replace function public.my_session_counts()
returns table(session_id uuid, booked_count bigint, capacity integer)
language sql stable security definer set search_path = '' as $$
  select s.id, (select count(*) from public.bookings b where b.session_id=s.id), s.capacity
  from public.sessions s
  where exists(select 1 from public.bookings mine where mine.session_id=s.id and mine.user_id=auth.uid());
$$;
revoke all on function public.my_session_counts() from public, anon;
grant execute on function public.my_session_counts() to authenticated;
commit;
