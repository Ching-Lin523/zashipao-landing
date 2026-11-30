-- Fail closed until attendance reconciliation has been validated.
begin;
create table public.attendance_release_gate (
  id boolean primary key default true check (id),
  validated boolean not null default false
);
alter table public.attendance_release_gate enable row level security;
revoke all on public.attendance_release_gate from public,anon,authenticated,service_role;
insert into public.attendance_release_gate(id,validated) values(true,false);
-- Only a database administrator may release this after the missing event reconciliation
-- and isolated-database validation are complete. No public API can enable it.
create or replace function public.record_verified_attendance(p_user_id uuid, p_session_id uuid, p_participant_sid text)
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
  if v_count >= 5 and exists(select 1 from public.attendance_release_gate where id=true and validated=true) then
    insert into public.hosting_eligibility(user_id) values(p_user_id) on conflict do nothing;
    insert into public.hosting_notification_outbox(user_id) values(p_user_id) on conflict do nothing;
  end if;
  return jsonb_build_object('qualifying_sessions',v_count,'eligible',exists(select 1 from public.hosting_eligibility where user_id=p_user_id));
end;
$$;
commit;
