// Run against a schema-only dump using CHAT_BASE_SCHEMA and PGLITE_MODULE. No live DB access.
const {PGlite}=require(process.env.PGLITE_MODULE || '@electric-sql/pglite');const fs=require('fs');const assert=require('assert/strict');const {randomUUID}=require('crypto');
(async()=>{const db=new PGlite();const q=async(s,p=[]) => (await db.query(s,p)).rows;try{
await db.exec(`create role anon;create role authenticated;create role service_role bypassrls;create schema auth;create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,raw_user_meta_data jsonb);create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;`);
await db.exec(fs.readFileSync(process.env.CHAT_BASE_SCHEMA,'utf8').split('\n').filter(l=>!l.startsWith('\\')).join('\n'));
await db.exec(fs.readFileSync('supabase/migrations/202611300001_room_chat.sql','utf8'));
await db.exec('set search_path=public');
const u=randomUUID(),o=randomUUID(),s=randomUUID(),m=randomUUID();
await q(`insert into auth.users(id,raw_user_meta_data) values($1,'{"nickname":"Test"}'),($2,'{}')`,[u,o]);
await q(`insert into sessions(id,title,starts_at,ends_at,is_published) values($1,'test',now()-interval '1 minute',now()+interval '50 minutes',true)`,[s]);
await q('insert into bookings(user_id,session_id) values($1,$2)',[u,s]);
await q("select set_config('request.jwt.claim.sub',$1,false)",[u]);
const call=async()=>q('select room_chat($1,$2,$3) as result',[s,m,'hello']);
assert.equal((await call())[0].result.length,1);assert.equal((await call())[0].result.length,1);console.log('PASS send and idempotent retry');
assert.equal((await q('select room_chat($1) as result',[s]))[0].result[0].text,'hello');console.log('PASS history read after reconnect');
await q("select set_config('request.jwt.claim.sub',$1,false)",[o]);await assert.rejects(()=>q('select room_chat($1)',[s]),/BOOKING_REQUIRED/);console.log('PASS unauthorized participant rejected');
await q("select set_config('request.jwt.claim.sub',$1,false)",[u]);await q("update sessions set ends_at=now()-interval '1 second' where id=$1",[s]);await assert.rejects(()=>call(),/SESSION_ENDED/);await assert.rejects(()=>q('select room_chat($1)',[s]),/SESSION_ENDED/);console.log('PASS ended room rejects reads and writes');
await q('select purge_expired_room_messages()');assert.equal((await q('select count(*)::int as n from room_messages'))[0].n,0);console.log('PASS expired messages deleted');
await db.exec('set role authenticated');await assert.rejects(()=>q('select * from room_messages'),/permission denied|row-level security/);console.log('PASS direct table access blocked');
}finally{await db.close()}})().catch(e=>{console.error(e.message);process.exitCode=1});
