\set ON_ERROR_STOP on

insert into auth.users(
  instance_id, id, aud, role, email, encrypted_password,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
) values (
  '00000000-0000-0000-0000-000000000000',
  '20000000-0000-0000-0000-000000000001',
  'authenticated', 'authenticated', 'legacy@example.test', '',
  '{}'::jsonb, '{}'::jsonb, now(), now()
);

insert into public.weekly_goals(id, user_id, title, weekly_count, active, created_at)
values (
  '30000000-0000-0000-0000-000000000001',
  '20000000-0000-0000-0000-000000000001',
  '舊每週運動', 2, true, timestamptz '2026-11-02 00:00:00+00'
);

insert into public.tasks(
  user_id, id, title, first_noticed, completed,
  weekly_goal_id, occurrence_week, occurrence_number
) values (
  '20000000-0000-0000-0000-000000000001', 900001,
  '舊每週運動｜11/02 這週第1次', date '2026-11-02', true,
  '30000000-0000-0000-0000-000000000001', date '2026-11-02', 1
);
