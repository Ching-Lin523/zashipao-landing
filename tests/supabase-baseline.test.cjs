const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const migrationsDir = path.join(root, 'supabase', 'migrations');
const legacyMigrationsDir = path.join(root, 'supabase', 'migrations_legacy_pre_baseline');
const baselineSnapshot = fs.readFileSync(
  path.join(root, 'supabase', 'baselines', '20261219_production_public.sql'),
  'utf8'
);
const schemaMigration = fs.readFileSync(
  path.join(migrationsDir, '202612190001_production_schema_baseline.sql'),
  'utf8'
);
const privilegeMigration = fs.readFileSync(
  path.join(migrationsDir, '202612190002_production_privileges_baseline.sql'),
  'utf8'
);

assert.equal(schemaMigration, baselineSnapshot, 'active schema baseline must match the reviewed production snapshot');
assert.deepEqual(
  fs.readdirSync(migrationsDir).filter((name) => name.endsWith('.sql')).sort(),
  [
    '202612190001_production_schema_baseline.sql',
    '202612190002_production_privileges_baseline.sql',
    '202612200001_attendance_span_eligibility.sql',
    '202612200002_moderation.sql',
    '202612300001_room_task_editing.sql'
  ],
  'active migration history must start at the production baseline'
);
assert.equal(
  fs.readdirSync(legacyMigrationsDir).filter((name) => name.endsWith('.sql')).length,
  41,
  'all pre-baseline migrations must remain available as read-only history'
);

for (const fragment of [
  'CREATE TABLE IF NOT EXISTS "public"."user_preferences"',
  'CREATE POLICY "Own preferences" ON "public"."user_preferences"',
  'CREATE OR REPLACE TRIGGER "validate_user_time_zone"',
  'ALTER TABLE "public"."user_preferences" ENABLE ROW LEVEL SECURITY'
]) {
  assert.ok(schemaMigration.includes(fragment), `schema baseline is missing ${fragment}`);
}

for (const fragment of [
  'GRANT INSERT, SELECT, UPDATE ON TABLE "public"."user_preferences" TO "authenticated"',
  'REVOKE ALL ON TABLE "public"."user_preferences" FROM "anon"'
]) {
  assert.ok(privilegeMigration.includes(fragment), `privilege baseline is missing ${fragment}`);
}

console.log('PASS Supabase baseline snapshot, active history, user preferences, RLS and privileges');
