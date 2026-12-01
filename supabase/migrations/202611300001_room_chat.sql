begin;
create table public.room_messages (
  id uuid primary key,
  session_id uuid not null references public.sessions(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  name text not null,
  body text not null check (char_length(body) between 1 and 500),
  created_at timestamptz not null default clock_timestamp()
);
create index room_messages_session_order on public.room_messages(session_id,created_at,id);
alter table public.room_messages enable row level security;
revoke all on public.room_messages from public,anon,authenticated;
-- Access only through this RPC; room authorization is rechecked on every call.
create function public.room_chat(p_session_id uuid, p_id uuid default null, p_body text default null)
returns jsonb language plpgsql security definer set search_path='' as $$
declare
  v_user uuid := auth.uid();
  v_name text;
  v_existing public.room_messages;
  v_messages jsonb;
begin
  perform public.get_session_room(p_session_id);
  if exists(select 1 from public.sessions where id=p_session_id and ends_at<=clock_timestamp()) then
    raise exception 'SESSION_ENDED';
  end if;
  if p_body is not null then
    if p_id is null or char_length(btrim(p_body)) not between 1 and 500 then
      raise exception 'INVALID_MESSAGE';
    end if;
    -- Serialize sends per user to enforce the limit even across tabs.
    perform pg_advisory_xact_lock(hashtextextended(v_user::text, 731));
    select * into v_existing from public.room_messages where id=p_id;
    if found then
      if v_existing.user_id <> v_user or v_existing.session_id <> p_session_id or v_existing.body <> btrim(p_body) then
        raise exception 'INVALID_MESSAGE';
      end if;
    else
      if (select count(*) from public.room_messages where user_id=v_user and created_at > clock_timestamp()-interval '10 seconds') >= 10 then
        raise exception 'CHAT_RATE_LIMIT';
      end if;
      select left(coalesce(nullif(btrim(raw_user_meta_data->>'nickname'),''),nullif(btrim(raw_user_meta_data->>'full_name'),''),nullif(btrim(raw_user_meta_data->>'name'),''),'夥伴'),80)
        into v_name from auth.users where id=v_user;
      insert into public.room_messages(id,session_id,user_id,name,body) values(p_id,p_session_id,v_user,coalesce(v_name,'夥伴'),btrim(p_body));
    end if;
  end if;
  select coalesce(jsonb_agg(jsonb_build_object('id',id,'name',name,'text',body,'own',user_id=v_user) order by created_at,id),'[]'::jsonb)
    into v_messages from public.room_messages where session_id=p_session_id;
  return v_messages;
end;
$$;
revoke all on function public.room_chat(uuid,uuid,text) from public,anon;
grant execute on function public.room_chat(uuid,uuid,text) to authenticated;
create function public.purge_expired_room_messages() returns void
language sql security definer set search_path='' as $$
  delete from public.room_messages m using public.sessions s where m.session_id=s.id and s.ends_at<=now();
$$;
revoke all on function public.purge_expired_room_messages() from public,anon,authenticated;
commit;
