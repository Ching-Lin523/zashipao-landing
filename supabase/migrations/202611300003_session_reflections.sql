begin;
create table public.session_reflections (
  booking_id uuid primary key references public.session_results(booking_id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade,
  progress text not null check (progress in ('done','partial','pause')),
  next_step text not null default '' check (char_length(next_step) <= 500),
  updated_at timestamptz not null default now()
);
alter table public.session_reflections enable row level security;
revoke all on public.session_reflections from public, anon, authenticated;
create function public.session_reflection(p_session_id uuid, p_progress text default null, p_next_step text default '') returns jsonb
language plpgsql security definer set search_path = '' as $$
declare v_booking uuid; v_result jsonb;
begin
  if auth.uid() is null then raise exception 'AUTH_REQUIRED'; end if;
  perform public.get_session_result(p_session_id);
  select booking_id into strict v_booking from public.session_results where session_id=p_session_id and user_id=auth.uid();
  if p_progress is not null then
    if p_progress not in ('done','partial','pause') or char_length(coalesce(p_next_step,'')) > 500 then raise exception 'INVALID_REFLECTION'; end if;
    insert into public.session_reflections(booking_id,user_id,progress,next_step)
    values(v_booking,auth.uid(),p_progress,trim(coalesce(p_next_step,'')))
    on conflict(booking_id) do update set progress=excluded.progress,next_step=excluded.next_step,updated_at=now();
  end if;
  select jsonb_build_object('progress',progress,'next_step',next_step) into v_result from public.session_reflections where booking_id=v_booking and user_id=auth.uid();
  return v_result;
end;
$$;
revoke all on function public.session_reflection(uuid,text,text) from public,anon;
grant execute on function public.session_reflection(uuid,text,text) to authenticated;
commit;
