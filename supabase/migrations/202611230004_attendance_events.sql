-- Draft: requires PostgreSQL 14+ range_agg. Apply only in an isolated project first.
begin;
create table public.attendance_events (
  event_id text primary key,
  event_type text not null check(event_type in ('participant_joined','participant_left')),
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references public.sessions(id) on delete cascade,
  room_sid text not null,
  participant_sid text not null,
  occurred_at timestamptz not null,
  received_at timestamptz not null default now(),
  unique(room_sid,participant_sid,event_type)
);
create index attendance_events_account_session on public.attendance_events(user_id,session_id);
alter table public.attendance_events enable row level security;
revoke all on public.attendance_events from public,anon,authenticated;
grant select on public.attendance_events to service_role;

create table public.reconciled_attendance (
  user_id uuid not null references auth.users(id) on delete cascade,
  session_id uuid not null references public.sessions(id) on delete cascade,
  verified_seconds double precision not null default 0,
  pending_connections integer not null default 0,
  updated_at timestamptz not null default now(),
  primary key(user_id,session_id)
);
alter table public.reconciled_attendance enable row level security;
revoke all on public.reconciled_attendance from public,anon,authenticated;
grant select on public.reconciled_attendance to authenticated;
create policy attendance_owner_read on public.reconciled_attendance for select to authenticated using(user_id=auth.uid());

-- Browser polling is no longer a source of attendance credit.
create or replace function public.record_verified_attendance(p_user_id uuid,p_session_id uuid,p_participant_sid text)
returns jsonb language plpgsql security definer set search_path='' as $$
begin
  raise exception 'ATTENDANCE_WEBHOOK_REQUIRED';
end;
$$;

create function public.record_attendance_event(
  p_event_id text,p_event_type text,p_session_id uuid,p_user_id uuid,
  p_room_sid text,p_participant_sid text,p_occurred_at timestamptz
) returns void language plpgsql security definer set search_path='' as $$
declare
  v_start timestamptz; v_end timestamptz;
  v_seconds double precision; v_pending integer; v_count integer;
begin
  if p_event_id is null or length(p_event_id) not between 1 and 256
    or p_event_type is null or p_event_type not in ('participant_joined','participant_left')
    or p_room_sid is null or length(p_room_sid) not between 1 and 256
    or p_participant_sid is null or length(p_participant_sid) not between 1 and 256
    or p_user_id is null or p_session_id is null or p_occurred_at is null
    or not isfinite(p_occurred_at) or p_occurred_at > clock_timestamp()+interval '5 minutes'
  then raise exception 'INVALID_ATTENDANCE_EVENT'; end if;
  perform pg_advisory_xact_lock(hashtextextended(p_user_id::text,1123));
  -- Deleted accounts/bookings are not resurrected by delayed webhook delivery.
  select s.starts_at,s.ends_at into v_start,v_end from public.sessions s
    join public.bookings b on b.session_id=s.id
    where s.id=p_session_id and b.user_id=p_user_id;
  if not found then return; end if;
  insert into public.attendance_events(event_id,event_type,user_id,session_id,room_sid,participant_sid,occurred_at)
    values(p_event_id,p_event_type,p_user_id,p_session_id,p_room_sid,p_participant_sid,p_occurred_at)
    on conflict do nothing;
  -- Repeated transport delivery is idempotent; contradictory events cannot change credit.
  if not exists(select 1 from public.attendance_events where event_id=p_event_id and event_type=p_event_type
    and user_id=p_user_id and session_id=p_session_id and room_sid=p_room_sid
    and participant_sid=p_participant_sid and occurred_at=p_occurred_at) then
    raise exception 'ATTENDANCE_EVENT_CONFLICT';
  end if;
  with pairs as (
    select room_sid,participant_sid,
      min(occurred_at) filter(where event_type='participant_joined') as joined,
      min(occurred_at) filter(where event_type='participant_left') as departed
    from public.attendance_events where user_id=p_user_id and session_id=p_session_id
    group by room_sid,participant_sid
  ), intervals as (
    select tstzrange(greatest(joined,v_start),least(departed,v_end),'[)') as span
    from pairs where joined is not null and departed is not null
      and greatest(joined,v_start)<least(departed,v_end)
  ), merged as (
    select range_agg(span) as spans from intervals
  )
  select coalesce((select sum(extract(epoch from upper(span)-lower(span)))
    from merged cross join lateral unnest(spans) as span),0),
    (select count(*) from pairs where joined is null or departed is null or departed<joined)
    into v_seconds,v_pending;
  insert into public.reconciled_attendance(user_id,session_id,verified_seconds,pending_connections)
    values(p_user_id,p_session_id,v_seconds,v_pending)
    on conflict(user_id,session_id) do update set verified_seconds=excluded.verified_seconds,
      pending_connections=excluded.pending_connections,updated_at=clock_timestamp();
  select count(*) into v_count from public.reconciled_attendance
    where user_id=p_user_id and verified_seconds>=2400;
  if v_count>=5 and exists(select 1 from public.attendance_release_gate where id and validated) then
    insert into public.hosting_eligibility(user_id) values(p_user_id) on conflict do nothing;
    insert into public.hosting_notification_outbox(user_id) values(p_user_id) on conflict do nothing;
  end if;
end;
$$;
revoke all on function public.record_attendance_event(text,text,uuid,uuid,text,text,timestamptz) from public,anon,authenticated;
grant execute on function public.record_attendance_event(text,text,uuid,uuid,text,text,timestamptz) to service_role;

create or replace function public.get_hosting_status()
returns jsonb language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  return jsonb_build_object(
    'eligible',exists(select 1 from public.hosting_eligibility where user_id=auth.uid()),
    'qualifying_sessions',(select count(*) from public.reconciled_attendance where user_id=auth.uid() and verified_seconds>=2400),
    'pending_sessions',(select count(*) from public.reconciled_attendance where user_id=auth.uid() and pending_connections>0));
end;
$$;
commit;
