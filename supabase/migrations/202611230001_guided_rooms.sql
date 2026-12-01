-- DRAFT: review and validate on an isolated database before applying.
-- Existing sessions keep their original duration and guidance_version = 0.
begin;
alter table public.sessions
  add column room_kind text not null default 'quiet' check (room_kind in ('quiet','hosted')),
  add column creator_id uuid references auth.users(id) on delete set null,
  add column host_id uuid references auth.users(id) on delete set null,
  add column guidance_version integer not null default 0 check (guidance_version in (0,1)),
  add constraint guided_duration check (guidance_version = 0 or ends_at = starts_at + interval '55 minutes');

create table public.session_attendance (
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references public.sessions(id) on delete cascade,
  participant_sid text not null,
  last_verified_at timestamptz not null,
  verified_seconds double precision not null default 0 check (verified_seconds >= 0),
  qualified_at timestamptz,
  primary key (user_id, session_id)
);
create table public.hosting_eligibility (
  user_id uuid primary key references auth.users(id) on delete cascade,
  unlocked_at timestamptz not null default now()
);
create table public.hosting_notification_outbox (
  user_id uuid primary key references auth.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  provider_message_id text
);
alter table public.session_attendance enable row level security;
alter table public.hosting_eligibility enable row level security;
alter table public.hosting_notification_outbox enable row level security;
revoke all on public.session_attendance, public.hosting_eligibility, public.hosting_notification_outbox from anon, authenticated;
grant select on public.session_attendance, public.hosting_eligibility to authenticated;
create policy "Read own attendance" on public.session_attendance for select to authenticated using (user_id = auth.uid());
create policy "Read own hosting eligibility" on public.hosting_eligibility for select to authenticated using (user_id = auth.uid());

-- Only the application server may submit LiveKit-verified samples.
-- Never accept a duration, clock or user ID supplied by the browser.
create function public.record_verified_attendance(p_user_id uuid, p_session_id uuid, p_participant_sid text)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare
  v_now timestamptz := clock_timestamp();
  v_row public.session_attendance%rowtype;
  v_count integer;
  v_delta double precision := 0;
begin
  if p_participant_sid is null or length(p_participant_sid) = 0 then raise exception 'INVALID_PARTICIPANT'; end if;
  -- Serializes all sessions/tabs for one account, including the fifth-session unlock.
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text, 1123));
  if not exists(select 1 from public.sessions s join public.bookings b on b.session_id = s.id
    where s.id = p_session_id and b.user_id = p_user_id and s.is_published
      and s.starts_at <= v_now and s.ends_at > v_now
      and not exists(select 1 from public.session_results r where r.booking_id=b.id and r.finished_at is not null)) then
    raise exception 'ATTENDANCE_CLOSED';
  end if;
  select * into v_row from public.session_attendance where user_id=p_user_id and session_id=p_session_id for update;
  if found and v_row.participant_sid = p_participant_sid then
    v_delta := extract(epoch from (v_now - v_row.last_verified_at));
    -- Missed/background samples are not backfilled; reconnects start a new interval.
    if v_delta < 0 or v_delta > 30 then v_delta := 0; end if;
  end if;
  insert into public.session_attendance(user_id, session_id, participant_sid, last_verified_at, verified_seconds)
    values(p_user_id,p_session_id,p_participant_sid,v_now,0)
    on conflict(user_id,session_id) do update set participant_sid=excluded.participant_sid,
      last_verified_at=excluded.last_verified_at, verified_seconds=public.session_attendance.verified_seconds+v_delta;
  update public.session_attendance set qualified_at=coalesce(qualified_at,v_now)
    where user_id=p_user_id and session_id=p_session_id and verified_seconds >= 2400;
  select count(*) into v_count from public.session_attendance where user_id=p_user_id and qualified_at is not null;
  if v_count >= 5 then
    insert into public.hosting_eligibility(user_id) values(p_user_id) on conflict do nothing;
    insert into public.hosting_notification_outbox(user_id) values(p_user_id) on conflict do nothing;
  end if;
  return jsonb_build_object('qualifying_sessions',v_count,'eligible',exists(select 1 from public.hosting_eligibility where user_id=p_user_id));
end;
$$;
revoke all on function public.record_verified_attendance(uuid,uuid,text) from public,anon,authenticated;
grant execute on function public.record_verified_attendance(uuid,uuid,text) to service_role;

create function public.get_hosting_status()
returns jsonb language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  return jsonb_build_object('eligible',exists(select 1 from public.hosting_eligibility where user_id=auth.uid()),
    'qualifying_sessions',(select count(*) from public.session_attendance where user_id=auth.uid() and qualified_at is not null));
end;
$$;
revoke all on function public.get_hosting_status() from public,anon;
grant execute on function public.get_hosting_status() to authenticated;

create function public.create_guided_session(p_kind text, p_starts_at timestamptz, p_task_ids bigint[], p_title text default '')
returns uuid language plpgsql security definer set search_path = '' as $$
declare v_user uuid := auth.uid(); v_id uuid;
begin
  if v_user is null then raise exception 'AUTH_REQUIRED'; end if;
  perform pg_advisory_xact_lock(hashtextextended(v_user::text,1123));
  if not exists(select 1 from public.hosting_eligibility where user_id=v_user) then raise exception 'HOSTING_LOCKED'; end if;
  if p_kind is null or p_kind not in ('quiet','hosted') then raise exception 'INVALID_ROOM_KIND'; end if;
  if p_starts_at is null or p_starts_at <= clock_timestamp() or p_starts_at > clock_timestamp()+interval '12 weeks' then raise exception 'INVALID_START'; end if;
  if length(coalesce(p_title,'')) > 80 then raise exception 'TITLE_TOO_LONG'; end if;
  if exists(select 1 from public.bookings b join public.sessions s on s.id=b.session_id where b.user_id=v_user
    and s.starts_at < p_starts_at+interval '55 minutes' and s.ends_at > p_starts_at) then raise exception 'BOOKING_TIME_CONFLICT'; end if;
  insert into public.sessions(title,starts_at,ends_at,capacity,is_published,room_kind,creator_id,host_id,guidance_version)
    values(coalesce(nullif(btrim(p_title),''),'雜事房'),p_starts_at,p_starts_at+interval '55 minutes',5,true,p_kind,v_user,
      case when p_kind='hosted' then v_user else null end,1) returning id into v_id;
  -- Use the existing booking path for capacity, overlap checks, result/event creation.
  perform public.book_session(v_id, p_task_ids);
  return v_id;
end;
$$;
revoke all on function public.create_guided_session(text,timestamptz,bigint[],text) from public,anon;
grant execute on function public.create_guided_session(text,timestamptz,bigint[],text) to authenticated;

-- Preserve existing authorization/task logic; enrich its response only.
alter function public.get_session_room(uuid) rename to get_session_room_before_guidance;
revoke all on function public.get_session_room_before_guidance(uuid) from public,anon,authenticated;
create function public.get_session_room(p_session_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_base jsonb; v_metadata jsonb;
begin
  v_base := public.get_session_room_before_guidance(p_session_id);
  select jsonb_build_object('room_kind',s.room_kind,'guidance_version',s.guidance_version,'host_id',s.host_id,
    'host_name',coalesce(nullif(left(btrim(u.raw_user_meta_data->>'nickname'),24),''),'夥伴'))
    into v_metadata from public.sessions s left join auth.users u on u.id=s.host_id where s.id=p_session_id;
  return v_base || v_metadata;
end;
$$;
revoke all on function public.get_session_room(uuid) from public,anon;
grant execute on function public.get_session_room(uuid) to authenticated;
create function public.list_guided_sessions()
returns table(id uuid,title text,starts_at timestamptz,ends_at timestamptz,capacity integer,booked_count bigint,room_kind text,guidance_version integer,host_name text)
language sql stable security definer set search_path = '' as $$
  select a.id,a.title,a.starts_at,a.ends_at,a.capacity,a.booked_count,s.room_kind,s.guidance_version,
    case when s.host_id is not null then coalesce(nullif(left(btrim(u.raw_user_meta_data->>'nickname'),24),''),'夥伴') else null end
  from public.list_available_sessions() a join public.sessions s on s.id=a.id
  left join auth.users u on u.id=s.host_id order by a.starts_at;
$$;
revoke all on function public.list_guided_sessions() from public;
grant execute on function public.list_guided_sessions() to anon,authenticated;
commit;
