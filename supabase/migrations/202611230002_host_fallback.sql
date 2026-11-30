-- DRAFT. Apply only after guided_rooms in an isolated database first.
begin;
alter table public.sessions add column host_fallback_reason text
  check (host_fallback_reason in ('booking_cancelled','account_removed'));

-- Also handles auth.users ON DELETE SET NULL without keeping a phantom host.
create function public.normalize_missing_session_host()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if old.host_id is not null and new.host_id is null and new.room_kind = 'hosted' then
    new.room_kind := 'quiet';
    new.host_fallback_reason := coalesce(new.host_fallback_reason,'account_removed');
  end if;
  return new;
end;
$$;
revoke all on function public.normalize_missing_session_host() from public,anon,authenticated;
create trigger normalize_missing_session_host before update of host_id on public.sessions
  for each row execute function public.normalize_missing_session_host();

create function public.handle_host_booking_removed()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  -- Existing cancellation locks the session. Other participants and their tasks stay intact.
  update public.sessions set host_id=null, room_kind='quiet', host_fallback_reason='booking_cancelled'
    where id=old.session_id and host_id=old.user_id and guidance_version=1 and ends_at>clock_timestamp();
  return old;
end;
$$;
revoke all on function public.handle_host_booking_removed() from public,anon,authenticated;
create trigger host_booking_removed after delete on public.bookings
  for each row execute function public.handle_host_booking_removed();

create or replace function public.get_session_room(p_session_id uuid)
returns jsonb language plpgsql security definer set search_path = '' as $$
declare v_base jsonb; v_metadata jsonb;
begin
  v_base := public.get_session_room_before_guidance(p_session_id);
  select jsonb_build_object('room_kind',s.room_kind,'guidance_version',s.guidance_version,'host_id',s.host_id,
    'host_fallback_reason',s.host_fallback_reason,
    'host_name',coalesce(nullif(left(btrim(u.raw_user_meta_data->>'nickname'),24),''),'夥伴'))
    into v_metadata from public.sessions s left join auth.users u on u.id=s.host_id where s.id=p_session_id;
  return v_base || v_metadata;
end;
$$;
commit;
