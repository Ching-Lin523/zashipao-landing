-- Keep guided room creation on the shared booking path after tasks become optional.
begin;

create or replace function public.create_guided_session(p_kind text, p_starts_at timestamptz, p_task_ids bigint[], p_title text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  v_id uuid;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text,1123));
  if not exists(select 1 from public.hosting_eligibility where user_id=v_user) then raise exception 'HOSTING_LOCKED'; end if;
  if (select count(*) from public.sessions where creator_id=v_user and is_published and ends_at>clock_timestamp()) >= 3 then raise exception 'HOSTING_LIMIT'; end if;
  if p_kind is null or p_kind not in ('quiet','hosted') then raise exception 'INVALID_ROOM_KIND'; end if;
  if p_starts_at is null or p_starts_at <= clock_timestamp() or p_starts_at > clock_timestamp()+interval '12 weeks' then raise exception 'INVALID_START'; end if;
  if length(coalesce(p_title,'')) > 80 then raise exception 'TITLE_TOO_LONG'; end if;
  if exists(select 1 from public.bookings b join public.sessions s on s.id=b.session_id where b.user_id=v_user
    and s.starts_at < p_starts_at+interval '55 minutes' and s.ends_at > p_starts_at) then raise exception 'BOOKING_TIME_CONFLICT'; end if;

  insert into public.sessions(title,starts_at,ends_at,capacity,is_published,room_kind,creator_id,host_id,guidance_version)
    values(coalesce(nullif(btrim(p_title),''),'雜事房'),p_starts_at,p_starts_at+interval '55 minutes',5,true,p_kind,v_user,
      case when p_kind='hosted' then v_user else null end,1) returning id into v_id;

  perform public.book_session(v_id,p_task_ids);
  return v_id;
end;
$$;

revoke all on function public.create_guided_session(text,timestamptz,bigint[],text) from public,anon;
grant execute on function public.create_guided_session(text,timestamptz,bigint[],text) to authenticated;

create function public.manage_created_session(p_session_id uuid, p_action text, p_expected_others integer, p_starts_at timestamptz default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := auth.uid();
  s public.sessions%rowtype;
  others integer;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text,1123));
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_user::text,20261018));
  select * into s from public.sessions where id=p_session_id for update;
  if not found or s.creator_id is distinct from v_user then raise exception 'NOT_CREATOR'; end if;
  if not s.is_published or s.ends_at<=clock_timestamp() then raise exception 'SESSION_ENDED'; end if;
  if not exists(select 1 from public.bookings where session_id=s.id and user_id=v_user) then raise exception 'BOOKING_NOT_FOUND'; end if;
  select count(*) into others from public.bookings where session_id=s.id and user_id<>v_user;
  if p_expected_others is distinct from others then raise exception 'PARTICIPANTS_CHANGED'; end if;
  if p_action='reschedule' then
    if s.starts_at<=clock_timestamp() then raise exception 'SESSION_STARTED'; end if;
    if others>0 then raise exception 'HAS_PARTICIPANTS'; end if;
    if p_starts_at is null or p_starts_at<=clock_timestamp() or p_starts_at>clock_timestamp()+interval '12 weeks' then raise exception 'INVALID_START'; end if;
    if exists(select 1 from public.bookings b join public.sessions x on x.id=b.session_id where b.user_id=v_user and x.id<>s.id
      and x.starts_at<p_starts_at+(s.ends_at-s.starts_at) and x.ends_at>p_starts_at) then raise exception 'BOOKING_TIME_CONFLICT'; end if;
    update public.sessions set starts_at=p_starts_at,ends_at=p_starts_at+(s.ends_at-s.starts_at) where id=s.id;
  elsif p_action='exit' then
    -- Keep the session record for audit; unpublish only an unstarted, empty room.
    if others=0 and s.starts_at>clock_timestamp() then
      update public.sessions set is_published=false where id=s.id;
    end if;
    delete from public.bookings where session_id=s.id and user_id=v_user;
    -- The existing host_booking_removed trigger converts hosted rooms to quiet.
  else raise exception 'INVALID_ACTION';
  end if;
end;
$$;
revoke all on function public.manage_created_session(uuid,text,integer,timestamptz) from public,anon;
grant execute on function public.manage_created_session(uuid,text,integer,timestamptz) to authenticated;
-- Old cancellation entry points must not bypass creator confirmation semantics.
do $$
declare definition text;
begin
  select pg_get_functiondef('public.cancel_booking(uuid)'::regprocedure) into definition;
  if position('CREATOR_MANAGEMENT_REQUIRED' in definition)=0 then
    if position('if v_session.starts_at <= clock_timestamp()' in definition)=0 then
      raise exception 'Unexpected cancel_booking definition';
    end if;
    definition := replace(definition,'if v_session.starts_at <= clock_timestamp()',
      'if v_session.creator_id = v_user then raise exception ''CREATOR_MANAGEMENT_REQUIRED''; end if; if v_session.starts_at <= clock_timestamp()');
    execute definition;
  end if;
end $$;
commit;
