-- Minimal compatibility fixture only: not a production schema or deployment migration.
create role anon;
create role authenticated;
create role service_role bypassrls;
create schema auth;
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
grant usage on schema auth,public to anon,authenticated,service_role;
create table public.sessions(id uuid primary key default gen_random_uuid(),title text,starts_at timestamptz,ends_at timestamptz,capacity integer default 5,is_published boolean default true);
create table public.bookings(id uuid primary key default gen_random_uuid(),user_id uuid references auth.users on delete cascade,session_id uuid references public.sessions on delete cascade,unique(user_id,session_id));
create table public.session_results(booking_id uuid references public.bookings on delete cascade,finished_at timestamptz);
create function public.get_session_room(uuid) returns jsonb language sql as $$ select '{}'::jsonb $$;
create function public.list_available_sessions() returns table(id uuid,title text,starts_at timestamptz,ends_at timestamptz,capacity integer,booked_count bigint) language sql as $$ select id,title,starts_at,ends_at,capacity,0::bigint from public.sessions $$;
