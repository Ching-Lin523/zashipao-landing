-- Draft only. Depends on 202611230001-004; validate in an isolated project.
begin;
alter table public.hosting_notification_outbox
  add column delivery_id uuid not null default gen_random_uuid(),
  add column payload jsonb,
  add column first_attempt_at timestamptz,
  add column next_attempt_at timestamptz not null default now(),
  add column attempts integer not null default 0,
  add column lease_id uuid,
  add column lease_until timestamptz,
  add column needs_review boolean not null default false,
  add column last_error text;

create function public.claim_hosting_email(p_template jsonb)
returns jsonb language plpgsql security definer set search_path='' as $$
declare v public.hosting_notification_outbox%rowtype; v_email text; v_lease uuid := gen_random_uuid();
begin
  if not exists(select 1 from public.attendance_release_gate where id and validated) then return null; end if;
  -- Never automatically resend after the provider's 24-hour idempotency window.
  update public.hosting_notification_outbox set needs_review=true,last_error='RETRY_WINDOW_EXPIRED'
    where sent_at is null and not needs_review and first_attempt_at < now()-interval '23 hours';
  select o.* into v from public.hosting_notification_outbox o
    join public.hosting_eligibility e on e.user_id=o.user_id
    where o.sent_at is null and not o.needs_review and o.next_attempt_at<=now()
      and (o.lease_until is null or o.lease_until<now())
    order by o.created_at limit 1 for update of o skip locked;
  if not found then return null; end if;
  select email into v_email from auth.users where id=v.user_id and email_confirmed_at is not null;
  if v_email is null or (v.payload is not null and v.payload->>'to' is distinct from v_email) then
    update public.hosting_notification_outbox set needs_review=true,last_error='RECIPIENT_REVIEW' where user_id=v.user_id;
    return null;
  end if;
  if v.attempts>=8 then
    update public.hosting_notification_outbox set needs_review=true,last_error='RETRY_LIMIT' where user_id=v.user_id;
    return null;
  end if;
  update public.hosting_notification_outbox set
    payload=coalesce(payload,jsonb_build_object('from',p_template->>'from','to',v_email,
      'subject',p_template->>'subject','text',p_template->>'text')),
    first_attempt_at=coalesce(first_attempt_at,now()),attempts=attempts+1,
    lease_id=v_lease,lease_until=now()+interval '2 minutes'
    where user_id=v.user_id returning * into v;
  return jsonb_build_object('user_id',v.user_id,'delivery_id',v.delivery_id,'lease_id',v_lease,'payload',v.payload);
end;
$$;
create function public.finish_hosting_email(p_user_id uuid,p_lease_id uuid,p_message_id text,p_error text,p_permanent boolean)
returns boolean language plpgsql security definer set search_path='' as $$
begin
  update public.hosting_notification_outbox set
    sent_at=case when p_message_id is not null then now() else sent_at end,
    provider_message_id=coalesce(p_message_id,provider_message_id),
    last_error=left(p_error,100),needs_review=coalesce(p_permanent,false),
    next_attempt_at=now()+make_interval(secs=>least(3600,60*power(2,attempts)::integer)),
    lease_id=null,lease_until=null
    where user_id=p_user_id and lease_id=p_lease_id and sent_at is null;
  return found;
end;
$$;
revoke all on function public.claim_hosting_email(jsonb) from public,anon,authenticated;
revoke all on function public.finish_hosting_email(uuid,uuid,text,text,boolean) from public,anon,authenticated;
grant execute on function public.claim_hosting_email(jsonb) to service_role;
grant execute on function public.finish_hosting_email(uuid,uuid,text,text,boolean) to service_role;
commit;
