-- Apply to an isolated project first. No accounts granted admin; no purge schedule enabled.
begin;
create table public.moderation_admins(user_id uuid primary key references auth.users(id), created_at timestamptz not null default now());
create table public.reports (
 id uuid primary key default gen_random_uuid(), case_sequence bigint generated always as identity unique,
 report_number text generated always as ('R-' || lpad(case_sequence::text,greatest(5,length(case_sequence::text)),'0')) stored,
 request_id uuid not null, reporter_id uuid not null references auth.users(id), reported_user_id uuid not null references auth.users(id),
 session_id uuid not null references public.sessions(id), room_type text not null, reported_user_role text not null,
 category text not null check(category in ('nudity','sexual','harassment','disruption','recording','spam','underage','threat','other')),
 description text not null default '' check(char_length(description)<=500), incident_at timestamptz,
 severity text not null check(severity in ('P0','P1','P2','P3')), status text not null default 'pending' check(status in ('pending','in_review','resolved')),
 assigned_admin_id uuid references auth.users(id), resolution text, confirmed_violation boolean not null default false,
 related_report_id uuid references public.reports(id), legal_hold boolean not null default false,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), resolved_at timestamptz,
 unique(reporter_id,request_id), check(reporter_id<>reported_user_id)
);
create index reports_target on public.reports(reported_user_id,created_at);
create index reports_queue on public.reports(status,severity,created_at);
create table public.moderation_actions (
 id uuid primary key default gen_random_uuid(), request_id uuid not null unique, request_payload jsonb not null, report_id uuid not null references public.reports(id),
 target_user_id uuid not null references auth.users(id), admin_id uuid not null references auth.users(id),
 action_type text not null check(action_type in ('no_violation','insufficient','reminder','warning','investigation','suspend_1','suspend_7','suspend_30','permanent','revoke')),
 reason text not null check(char_length(reason) between 1 and 1000), public_reason text not null default '' check(char_length(public_reason)<=500),
 starts_at timestamptz not null default now(), expires_at timestamptz, review_at timestamptz, created_at timestamptz not null default now(), revoked_at timestamptz,
 check(action_type<>'investigation' or review_at is not null)
);
create index moderation_active on public.moderation_actions(target_user_id,expires_at) where revoked_at is null;
create table public.admin_audit_logs (
 id bigint generated always as identity primary key, admin_id uuid references auth.users(id), report_id uuid references public.reports(id),
 action text not null, previous_value jsonb, new_value jsonb, reason text, created_at timestamptz not null default now()
);
create table public.moderation_notes(id uuid primary key default gen_random_uuid(), report_id uuid not null references public.reports(id), admin_id uuid not null references auth.users(id), body text not null check(char_length(body) between 1 and 2000), created_at timestamptz not null default now());
create table public.moderation_copresence(session_id uuid references public.sessions(id), user_a uuid references auth.users(id), user_b uuid references auth.users(id), observed_at timestamptz not null default now(), primary key(session_id,user_a,user_b),check(user_a<user_b));
create table public.moderation_notifications (
 report_id uuid primary key references public.reports(id), delivery_id uuid not null default gen_random_uuid(), payload jsonb,
 state text not null default 'pending' check(state in ('pending','sending','sent','failed','review')),
 lease_id uuid, lease_until timestamptz, first_attempt_at timestamptz, retry_at timestamptz not null default now(), attempts integer not null default 0,
 provider_id text, last_error text, sent_at timestamptz
);
create table public.moderation_session_followups(session_id uuid primary key references public.sessions(id), report_id uuid not null references public.reports(id), host_id uuid not null references auth.users(id), handled_at timestamptz, created_at timestamptz not null default now());
create table public.moderation_retention(id boolean primary key default true check(id), retention_days integer check(retention_days>=1), enabled boolean not null default false);
insert into public.moderation_retention(id) values(true);
-- No direct Data API access, even for admins. All access is narrow, audited RPCs.
do $$ declare t text; begin
 foreach t in array array['moderation_admins','reports','moderation_actions','admin_audit_logs','moderation_notes','moderation_copresence','moderation_notifications','moderation_session_followups','moderation_retention'] loop
 execute format('alter table public.%I enable row level security',t);
 execute format('revoke all on public.%I from public,anon,authenticated',t);
 end loop;
end $$;
create function public.require_moderation_admin() returns uuid language plpgsql stable security definer set search_path='' as $$
begin
 if auth.uid() is null or not exists(select 1 from public.moderation_admins where user_id=auth.uid()) then raise exception 'ADMIN_REQUIRED'; end if;
 if coalesce(auth.jwt()->>'aal','')<>'aal2' then raise exception 'MFA_REQUIRED'; end if;
 return auth.uid();
end $$;
create function public.moderation_access() returns boolean language plpgsql stable security definer set search_path='' as $$ begin perform public.require_moderation_admin(); return true; end $$;
create function public.account_restriction(p_user uuid) returns jsonb language sql stable security definer set search_path='' as $$
 select jsonb_build_object('action',action_type,'reason',public_reason,'expires_at',expires_at,'review_at',review_at)
 from public.moderation_actions where target_user_id=p_user and revoked_at is null and starts_at<=now()
 and (expires_at is null or expires_at>now()) and action_type in ('investigation','suspend_1','suspend_7','suspend_30','permanent')
 order by expires_at desc nulls first,created_at desc limit 1;
$$;
create function public.my_account_restriction() returns jsonb language plpgsql stable security definer set search_path='' as $$
begin if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if; return public.account_restriction(auth.uid()); end $$;
create function public.assert_account_available(p_user uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if p_user is null then raise exception 'AUTH_REQUIRED'; end if;
 perform pg_advisory_xact_lock(hashtextextended(p_user::text,1123));
 if public.account_restriction(p_user) is not null then raise exception 'ACCOUNT_RESTRICTED'; end if;
end $$;
-- Guard actual table writes as well as browser RPC entry points.
create function public.moderation_booking_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin perform public.assert_account_available(new.user_id); return new; end $$;
create trigger moderation_booking_guard before insert or update of user_id,session_id on public.bookings for each row execute function public.moderation_booking_guard();
create function public.moderation_creation_guard() returns trigger language plpgsql security definer set search_path='' as $$
begin if new.creator_id is not null then perform public.assert_account_available(new.creator_id); end if; return new; end $$;
create trigger moderation_creation_guard before insert on public.sessions for each row execute function public.moderation_creation_guard();
-- Keep current product logic intact; deny direct access to the renamed implementations.
alter function public.book_session(uuid,bigint[]) rename to book_session_before_moderation;
revoke all on function public.book_session_before_moderation(uuid,bigint[]) from public,anon,authenticated;
create function public.book_session(p_session_id uuid,p_task_ids bigint[]) returns uuid language plpgsql security definer set search_path='' as $$
begin perform public.assert_account_available(auth.uid()); return public.book_session_before_moderation(p_session_id,p_task_ids); end $$;

alter function public.get_session_room(uuid) rename to get_session_room_before_moderation;
revoke all on function public.get_session_room_before_moderation(uuid) from public,anon,authenticated;
create function public.get_session_room(p_session_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin perform public.assert_account_available(auth.uid()); return public.get_session_room_before_moderation(p_session_id); end $$;
alter function public.get_waiting_session(uuid) rename to get_waiting_session_before_moderation;
revoke all on function public.get_waiting_session_before_moderation(uuid) from public,anon,authenticated;
create function public.get_waiting_session(p_session_id uuid) returns jsonb language plpgsql security definer set search_path='' as $$
begin perform public.assert_account_available(auth.uid()); return public.get_waiting_session_before_moderation(p_session_id); end $$;
-- Verified server-side LiveKit ACTIVE snapshot. Never callable by a participant.
create function public.record_moderation_copresence(p_session uuid,p_a uuid,p_b uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if p_a is null or p_b is null or p_a=p_b then raise exception 'INVALID_TARGET'; end if;
 if not exists(select 1 from public.sessions where id=p_session and starts_at<=now() and ends_at>now() and is_published) then raise exception 'SESSION_CLOSED'; end if;
 if (select count(*) from public.bookings where session_id=p_session and user_id in(p_a,p_b))<>2 then raise exception 'BOOKING_REQUIRED'; end if;
 insert into public.moderation_copresence values(p_session,least(p_a,p_b),greatest(p_a,p_b),now()) on conflict(session_id,user_a,user_b) do update set observed_at=excluded.observed_at;
end $$;
create function public.submit_report(p_request uuid,p_session uuid,p_target uuid,p_category text,p_description text) returns jsonb language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); r public.reports; s public.sessions; v_severity text;
begin
 if u is null then raise exception 'AUTH_REQUIRED'; end if;
 if p_request is null or p_target is null or p_target=u or p_session is null then raise exception 'INVALID_TARGET'; end if;
 if p_category is null or p_category not in ('nudity','sexual','harassment','disruption','recording','spam','underage','threat','other') or p_description is null or char_length(p_description)>500 or p_description ~ '[\x01-\x08\x0B\x0C\x0E-\x1F]'
 or (p_category='other' and btrim(p_description)='') then raise exception 'INVALID_REPORT'; end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,20261220));
 select * into r from public.reports where reporter_id=u and request_id=p_request;
 if found then
 if r.session_id<>p_session or r.reported_user_id<>p_target or r.category<>p_category or r.description<>btrim(p_description) then raise exception 'IDEMPOTENCY_CONFLICT'; end if;
 return jsonb_build_object('id',r.id,'report_number',r.report_number); end if;
 if (select count(*) from public.reports where reporter_id=u and created_at>now()-interval '1 hour')>=10 or (select count(*) from public.reports where reporter_id=u and created_at>now()-interval '1 minute')>=3 then raise exception 'REPORT_RATE_LIMIT'; end if;
 select * into s from public.sessions where id=p_session;
 if not found then raise exception 'NO_SHARED_PRESENCE'; end if;
 -- Completed webhook intervals must overlap in the SAME LiveKit room. Missing leave events are not proof.
 if not exists(select 1 from public.moderation_copresence where session_id=p_session and user_a=least(u,p_target) and user_b=greatest(u,p_target)) and not exists(
  select 1 from public.attendance_events a join public.attendance_events al on al.room_sid=a.room_sid and al.participant_sid=a.participant_sid and al.user_id=a.user_id and al.session_id=a.session_id and al.event_type='participant_left'
  join public.attendance_events b on b.room_sid=a.room_sid and b.session_id=a.session_id and b.user_id=p_target and b.event_type='participant_joined'
  join public.attendance_events bl on bl.room_sid=b.room_sid and bl.participant_sid=b.participant_sid and bl.session_id=b.session_id and bl.user_id=b.user_id and bl.event_type='participant_left'
  where a.session_id=p_session and a.user_id=u and a.event_type='participant_joined'
  and greatest(a.occurred_at,b.occurred_at,s.starts_at)<least(al.occurred_at,bl.occurred_at,s.ends_at)
 ) then raise exception 'NO_SHARED_PRESENCE'; end if;
 v_severity:=case when p_category in ('nudity','sexual','threat') then 'P0' when p_category in ('harassment','recording','spam','underage') then 'P1' when p_category='disruption' then 'P2' else 'P3' end;
 insert into public.reports(request_id,reporter_id,reported_user_id,session_id,room_type,reported_user_role,category,description,severity)
 values(p_request,u,p_target,p_session,s.room_kind,case when s.host_id=p_target then 'host' else 'participant' end,p_category,btrim(p_description),v_severity) returning * into r;
 insert into public.moderation_notifications(report_id) values(r.id);
 return jsonb_build_object('id',r.id,'report_number',r.report_number);
end $$;
create function public.moderation_list(p_status text default 'all',p_offset integer default 0) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid:=public.require_moderation_admin(); result jsonb;
begin
 if p_status not in ('all','pending','in_review','resolved') or p_offset<0 then raise exception 'INVALID_FILTER'; end if;
 select coalesce(jsonb_agg(x),'[]') into result from (
 select r.id,r.report_number,r.severity,r.category,r.status,r.created_at,r.confirmed_violation,
 left(coalesce(nullif(u.raw_user_meta_data->>'nickname',''),'房友'),80) as display_name,n.state as notification_state,
 (select count(*) from public.reports h where h.reported_user_id=r.reported_user_id) as report_count,
 (select count(*) from public.reports h where h.reported_user_id=r.reported_user_id and h.confirmed_violation and h.related_report_id is null) as violation_count
 from public.reports r join auth.users u on u.id=r.reported_user_id join public.moderation_notifications n on n.report_id=r.id
 where p_status='all' or r.status=p_status order by (r.status='resolved'),r.severity,r.created_at limit 50 offset p_offset
 ) x;
 insert into public.admin_audit_logs(admin_id,action,new_value) values(a,'list_reports',jsonb_build_object('status',p_status,'offset',p_offset));
 return result;
end $$;
create function public.moderation_detail(p_report uuid) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid:=public.require_moderation_admin(); r public.reports; result jsonb;
begin
 select * into r from public.reports where id=p_report; if not found then raise exception 'NOT_FOUND'; end if;
 insert into public.admin_audit_logs(admin_id,report_id,action) values(a,r.id,'view_report');
 select jsonb_build_object('report',to_jsonb(r),
 'accounts',(select jsonb_agg(jsonb_build_object('id',u.id,'email',u.email,'display_name',left(coalesce(u.raw_user_meta_data->>'nickname','房友'),80))) from auth.users u where u.id in(r.reporter_id,r.reported_user_id)),
 'session',(select jsonb_build_object('id',s.id,'title',s.title,'starts_at',s.starts_at,'ends_at',s.ends_at,'room_kind',s.room_kind,'host_id',s.host_id) from public.sessions s where id=r.session_id),
 'history',(select coalesce(jsonb_agg(jsonb_build_object('id',h.id,'report_number',h.report_number,'category',h.category,'status',h.status,'confirmed_violation',h.confirmed_violation,'created_at',h.created_at) order by h.created_at desc),'[]') from public.reports h where h.reported_user_id=r.reported_user_id or h.session_id=r.session_id),
 'actions',(select coalesce(jsonb_agg(to_jsonb(m) order by m.created_at desc),'[]') from public.moderation_actions m where target_user_id=r.reported_user_id),
 'presence',(select coalesce(jsonb_agg(jsonb_build_object('user_id',e.user_id,'event_type',e.event_type,'occurred_at',e.occurred_at) order by e.occurred_at),'[]') from public.attendance_events e where session_id=r.session_id and user_id in(r.reporter_id,r.reported_user_id)),
 'copresence',(select to_jsonb(c) from public.moderation_copresence c where session_id=r.session_id and user_a=least(r.reporter_id,r.reported_user_id) and user_b=greatest(r.reporter_id,r.reported_user_id)),
 'messages',(select coalesce(jsonb_agg(jsonb_build_object('user_id',m.user_id,'name',m.name,'body',m.body,'created_at',m.created_at) order by m.created_at),'[]') from public.room_messages m where session_id=r.session_id and user_id in(r.reporter_id,r.reported_user_id)),
 'notes',(select coalesce(jsonb_agg(to_jsonb(n) order by n.created_at),'[]') from public.moderation_notes n where report_id=r.id),
 'audit',(select coalesce(jsonb_agg(to_jsonb(l) order by l.created_at),'[]') from public.admin_audit_logs l where report_id=r.id),
 'notification',(select jsonb_build_object('state',n.state,'attempts',n.attempts,'last_error',n.last_error,'sent_at',n.sent_at) from public.moderation_notifications n where report_id=r.id),
 'host_followups',(select coalesce(jsonb_agg(to_jsonb(f)),'[]') from public.moderation_session_followups f where host_id=r.reported_user_id and handled_at is null)
 ) into result;
 return result;
end $$;
create function public.moderation_update(p_report uuid,p_request uuid,p_operation text,p_value jsonb,p_reason text) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid:=public.require_moderation_admin(); r public.reports; previous jsonb; act text; expiry timestamptz; review_time timestamptz; public_text text; prior public.moderation_actions;
begin
 if p_reason is null or char_length(btrim(p_reason)) not between 1 and 1000 then raise exception 'REASON_REQUIRED'; end if;
 select * into r from public.reports where id=p_report for update; if not found then raise exception 'NOT_FOUND'; end if;
 previous:=to_jsonb(r)-'description';
 if p_operation='action' then
  if p_request is null then raise exception 'REQUEST_REQUIRED'; end if;
  select * into prior from public.moderation_actions where request_id=p_request;
  if found then
   if prior.report_id<>p_report or prior.admin_id<>a or prior.action_type<>p_value->>'action' or prior.reason<>btrim(p_reason) or prior.request_payload<>p_value then raise exception 'IDEMPOTENCY_CONFLICT'; end if;
   return jsonb_build_object('saved',true); end if;
  act:=p_value->>'action'; public_text:=btrim(coalesce(p_value->>'public_reason',''));
  if act is null or act not in ('no_violation','insufficient','reminder','warning','investigation','suspend_1','suspend_7','suspend_30','permanent','revoke') then raise exception 'INVALID_ACTION'; end if;
  perform pg_advisory_xact_lock(hashtextextended(r.reported_user_id::text,1123));
  perform pg_advisory_xact_lock(hashtextextended(r.reported_user_id::text,20261018));
  if act in ('investigation','suspend_1','suspend_7','suspend_30','permanent') then
   if char_length(public_text) not between 1 and 500 then raise exception 'PUBLIC_REASON_REQUIRED'; end if;
   if act='investigation' then
    review_time:=(p_value->>'review_at')::timestamptz;
    if review_time is null or not isfinite(review_time) or review_time<=now() then raise exception 'REVIEW_TIME_REQUIRED'; end if;
    expiry:=review_time;
   elsif act<>'permanent' then expiry:=now()+case act when 'suspend_1' then interval '1 day' when 'suspend_7' then interval '7 days' else interval '30 days' end; end if;
   -- Capture host followups BEFORE deletion invokes existing host fallback trigger.
   insert into public.moderation_session_followups(session_id,report_id,host_id)
    select s.id,r.id,r.reported_user_id from public.sessions s where s.host_id=r.reported_user_id and starts_at>now() and is_published
    on conflict(session_id) do update set report_id=excluded.report_id,host_id=excluded.host_id,handled_at=null;
   delete from public.bookings b using public.sessions s where b.session_id=s.id and b.user_id=r.reported_user_id and s.starts_at>now();
  elsif act='revoke' then
   update public.moderation_actions set revoked_at=now() where target_user_id=r.reported_user_id and revoked_at is null and action_type in ('investigation','suspend_1','suspend_7','suspend_30','permanent');
  end if;
  insert into public.moderation_actions(request_id,request_payload,report_id,target_user_id,admin_id,action_type,reason,public_reason,expires_at,review_at)
   values(p_request,p_value,r.id,r.reported_user_id,a,act,btrim(p_reason),public_text,expiry,review_time);
  update public.reports set status=case when act='investigation' then 'in_review' else 'resolved' end,
   resolution=act,assigned_admin_id=a,resolved_at=case when act='investigation' then null else now() end,
   confirmed_violation=case when act in ('warning','suspend_1','suspend_7','suspend_30','permanent') then true when act in ('no_violation','insufficient') then false else confirmed_violation end where id=r.id;
 elsif p_operation='status' then
  if p_value->>'status' not in ('pending','in_review') or p_value->>'status' is null then raise exception 'INVALID_STATUS'; end if;
  update public.reports set status=p_value->>'status',assigned_admin_id=a,resolved_at=null where id=r.id;
 elsif p_operation='severity' then
  if p_value->>'severity' not in ('P0','P1','P2','P3') or p_value->>'severity' is null then raise exception 'INVALID_SEVERITY'; end if;
  update public.reports set severity=p_value->>'severity' where id=r.id;
 elsif p_operation='note' then
  if char_length(p_value->>'body') not between 1 and 2000 or p_value->>'body' is null then raise exception 'INVALID_NOTE'; end if;
  insert into public.moderation_notes(report_id,admin_id,body) values(r.id,a,p_value->>'body');
 elsif p_operation='related' then
  if not exists(select 1 from public.reports where id=(p_value->>'id')::uuid and id<>r.id and related_report_id is null and reported_user_id=r.reported_user_id and session_id=r.session_id) or exists(select 1 from public.reports where related_report_id=r.id) then raise exception 'INVALID_RELATED_REPORT'; end if;
  update public.reports set related_report_id=(p_value->>'id')::uuid where id=r.id;
 elsif p_operation='legal_hold' then
  if jsonb_typeof(p_value->'enabled')<>'boolean' then raise exception 'INVALID_HOLD'; end if;
  update public.reports set legal_hold=(p_value->>'enabled')::boolean where id=r.id;
 elsif p_operation='retry_email' then
  update public.moderation_notifications set state='pending',retry_at=now() where report_id=r.id and state='failed';
 elsif p_operation='host_handled' then
  update public.moderation_session_followups set handled_at=now() where session_id=(p_value->>'id')::uuid and host_id=r.reported_user_id;
 else raise exception 'INVALID_OPERATION'; end if;
 update public.reports set updated_at=clock_timestamp() where id=r.id;
 insert into public.admin_audit_logs(admin_id,report_id,action,previous_value,new_value,reason)
 values(a,r.id,p_operation,previous,jsonb_build_object('input',p_value,'report',(select to_jsonb(x)-'description' from public.reports x where id=r.id)),btrim(p_reason));
 return jsonb_build_object('saved',true);
end $$;
-- Audit and authorize a LiveKit disconnection before server calls the provider.
create function public.moderation_disconnect(p_report uuid,p_reason text,p_result text default null) returns jsonb language plpgsql security definer set search_path='' as $$
declare a uuid:=public.require_moderation_admin(); r public.reports;
begin
 if p_reason is null or char_length(btrim(p_reason)) not between 1 and 1000 then raise exception 'REASON_REQUIRED'; end if;
 select * into r from public.reports where id=p_report; if not found then raise exception 'NOT_FOUND'; end if;
 if public.account_restriction(r.reported_user_id) is null then raise exception 'RESTRICTION_REQUIRED'; end if;
 insert into public.admin_audit_logs(admin_id,report_id,action,reason,new_value) values(a,r.id,'disconnect',p_reason,jsonb_build_object('result',coalesce(p_result,'requested')));
 return jsonb_build_object('target_id',r.reported_user_id,'sessions',(select coalesce(jsonb_agg(s.id),'[]') from public.sessions s where s.starts_at<=now() and s.ends_at>now() and (s.id=r.session_id or exists(select 1 from public.bookings b where b.session_id=s.id and b.user_id=r.reported_user_id) or exists(select 1 from public.attendance_events e where e.session_id=s.id and e.user_id=r.reported_user_id))));
end $$;
-- Outbox leases and frozen payloads prevent parallel/retry duplicate notifications.
create function public.claim_moderation_email(p_from text,p_to text,p_site text) returns jsonb language plpgsql security definer set search_path='' as $$
declare n public.moderation_notifications; r public.reports; lease uuid:=gen_random_uuid();
begin
 select q.* into n from public.moderation_notifications q join public.reports x on x.id=q.report_id
 where ((q.state in ('pending','failed') and q.retry_at<=now()) or (q.state='sending' and q.lease_until<now()))
 order by x.severity,x.created_at for update of q skip locked limit 1;
 if not found then return null; end if;
 -- Resend idempotency lasts 24h. Uncertain older attempts require human provider reconciliation, never blind resend.
 if n.first_attempt_at<now()-interval '23 hours' then update public.moderation_notifications set state='review',last_error='PROVIDER_RECONCILIATION_REQUIRED' where report_id=n.report_id; return null; end if;
 select * into r from public.reports where id=n.report_id;
 update public.moderation_notifications set state='sending',lease_id=lease,lease_until=now()+interval '2 minutes',attempts=attempts+1,first_attempt_at=coalesce(first_attempt_at,now()),
 payload=coalesce(payload,jsonb_build_object('from',p_from,'to',p_to,'subject','[雜事房]['||r.severity||']'||case when r.severity='P0' then ' 緊急' else '' end||' 收到新的房友檢舉｜'||r.report_number,
 'text','雜事房收到一筆新的檢舉，請前往管理後台查看。'||E'\n\n案件編號：'||r.report_number||E'\n案件等級：'||r.severity||E'\n案件狀態：待審核\n\n前往管理後台：'||p_site||'/admin/reports/'||r.id))
 where report_id=n.report_id returning * into n;
 return jsonb_build_object('report_id',n.report_id,'delivery_id',n.delivery_id,'lease_id',lease,'payload',n.payload);
end $$;
create function public.finish_moderation_email(p_report uuid,p_lease uuid,p_provider text,p_error text) returns boolean language plpgsql security definer set search_path='' as $$
begin
 update public.moderation_notifications set state=case when p_provider is not null then 'sent' else 'failed' end,provider_id=p_provider,last_error=p_error,sent_at=case when p_provider is not null then now() end,retry_at=now()+interval '5 minutes',lease_until=null
 where report_id=p_report and lease_id=p_lease and state='sending'; return found;
end $$;
-- Configurable, manual-only redaction. Disabled by default. Holds/open cases/active sanctions are excluded.
create function public.redact_moderation_data(p_dry_run boolean default true) returns bigint language plpgsql security definer set search_path='' as $$
declare days integer; ids uuid[];
begin
 select retention_days into days from public.moderation_retention where id and enabled;
 if days is null then raise exception 'RETENTION_NOT_CONFIGURED'; end if;
 select array_agg(r.id) into ids from public.reports r where status='resolved' and resolved_at<now()-make_interval(days=>days) and not legal_hold
 and not exists(select 1 from public.reports x where (x.related_report_id=r.id or x.id=r.related_report_id) and (x.legal_hold or x.status<>'resolved'))
 and public.account_restriction(r.reported_user_id) is null;
 if not p_dry_run then
  update public.reports set description='[依保存政策清除]',updated_at=now() where id=any(ids);
  update public.moderation_notes set body='[依保存政策清除]' where report_id=any(ids);
  update public.moderation_actions set reason='[依保存政策清除]',public_reason='[依保存政策清除]',request_payload='{}' where report_id=any(ids);
  update public.admin_audit_logs set reason='[依保存政策清除]',previous_value=null,new_value=null where report_id=any(ids);
  -- Minimal identity/action/audit metadata retained; requires a separately approved deletion policy.
  insert into public.admin_audit_logs(action,new_value,reason) values('retention_redaction',jsonb_build_object('count',coalesce(cardinality(ids),0)),'Manual service-role retention run');
 end if; return coalesce(cardinality(ids),0);
end $$;
-- Function allowlist; service_role alone may record evidence or run workers/retention.
do $$ declare f record; begin
 for f in select p.oid::regprocedure as signature from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname in
 ('book_session','get_session_room','get_waiting_session','require_moderation_admin','moderation_access','account_restriction','my_account_restriction','assert_account_available','moderation_booking_guard','moderation_creation_guard','record_moderation_copresence','submit_report','moderation_list','moderation_detail','moderation_update','moderation_disconnect','claim_moderation_email','finish_moderation_email','redact_moderation_data') loop
 execute format('revoke all on function %s from public,anon,authenticated',f.signature);
 end loop;
end $$;
grant execute on function public.book_session(uuid,bigint[]),public.get_session_room(uuid),public.get_waiting_session(uuid),public.my_account_restriction(),public.moderation_access(),public.submit_report(uuid,uuid,uuid,text,text),public.moderation_list(text,integer),public.moderation_detail(uuid),public.moderation_update(uuid,uuid,text,jsonb,text),public.moderation_disconnect(uuid,text,text) to authenticated;
grant execute on function public.account_restriction(uuid),public.record_moderation_copresence(uuid,uuid,uuid),public.claim_moderation_email(text,text,text),public.finish_moderation_email(uuid,uuid,text,text),public.redact_moderation_data(boolean) to service_role;
commit;
