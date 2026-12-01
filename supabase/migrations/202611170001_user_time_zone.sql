-- NEW migration. Validate in an isolated database before production deployment.
begin;
create table public.user_preferences (
 user_id uuid primary key default auth.uid() references auth.users(id) on delete cascade,
 time_zone text,
 updated_at timestamptz not null default now()
);
alter table public.user_preferences enable row level security;
revoke all on public.user_preferences from public, anon, authenticated;
grant select, insert, update on public.user_preferences to authenticated;
create policy "Own preferences" on public.user_preferences for all to authenticated
 using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);

create function public.validate_user_time_zone() returns trigger
language plpgsql set search_path = '' as $$
begin
 -- Accept named zones, not DST-sensitive abbreviations such as PST/PDT.
 if new.time_zone is not null and (
   (new.time_zone <> 'UTC' and position('/' in new.time_zone) = 0)
   or new.time_zone like 'posix/%' or new.time_zone like 'right/%'
   or not exists (select 1 from pg_catalog.pg_timezone_names where name = new.time_zone)
 ) then raise exception 'INVALID_TIME_ZONE' using errcode = '22023'; end if;
 new.updated_at := now();
 return new;
end;
$$;
revoke all on function public.validate_user_time_zone() from public, anon, authenticated;
create trigger validate_user_time_zone before insert or update on public.user_preferences
 for each row execute function public.validate_user_time_zone();
commit;
