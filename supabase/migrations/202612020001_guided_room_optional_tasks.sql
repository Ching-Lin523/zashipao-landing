begin;

-- A host creates and books the room first. Personal tasks can be attached in
-- the optional follow-up step without exposing them as public room metadata.
create or replace function public.create_guided_session(p_kind text, p_starts_at timestamptz, p_task_ids bigint[], p_title text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_id uuid;
  v_booking uuid;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text,1123));
  if not exists(select 1 from public.hosting_eligibility where user_id=v_user) then raise exception 'HOSTING_LOCKED'; end if;
  if p_kind is null or p_kind not in ('quiet','hosted') then raise exception 'INVALID_ROOM_KIND'; end if;
  if p_starts_at is null or p_starts_at <= clock_timestamp() or p_starts_at > clock_timestamp()+interval '12 weeks' then raise exception 'INVALID_START'; end if;
  if length(coalesce(p_title,'')) > 80 then raise exception 'TITLE_TOO_LONG'; end if;
  if exists(select 1 from public.bookings b join public.sessions s on s.id=b.session_id where b.user_id=v_user
    and s.starts_at < p_starts_at+interval '55 minutes' and s.ends_at > p_starts_at) then raise exception 'BOOKING_TIME_CONFLICT'; end if;

  insert into public.sessions(title,starts_at,ends_at,capacity,is_published,room_kind,creator_id,host_id,guidance_version)
    values(coalesce(nullif(btrim(p_title),''),'雜事房'),p_starts_at,p_starts_at+interval '55 minutes',5,true,p_kind,v_user,
      case when p_kind='hosted' then v_user else null end,1) returning id into v_id;

  if coalesce(cardinality(p_task_ids),0) > 0 then
    perform public.book_session(v_id,p_task_ids);
  else
    insert into public.bookings(user_id,session_id) values(v_user,v_id) returning id into v_booking;
    insert into public.booking_events(action,booking_id,user_id,session_id,session_title,starts_at,ends_at)
      select 'booked',v_booking,v_user,id,title,starts_at,ends_at from public.sessions where id=v_id;
  end if;
  return v_id;
end;
$$;

revoke all on function public.create_guided_session(text,timestamptz,bigint[],text) from public,anon;
grant execute on function public.create_guided_session(text,timestamptz,bigint[],text) to authenticated;

commit;
