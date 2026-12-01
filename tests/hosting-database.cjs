// Run with PGLITE_MODULE pointing to an installed @electric-sql/pglite package.
// In-memory PostgreSQL; no env files, network, production DB, or real email.
const {PGlite}=require(process.env.PGLITE_MODULE || '@electric-sql/pglite');
const fs=require('node:fs');
const assert=require('node:assert/strict');
const {randomUUID}=require('node:crypto');
(async()=>{
 const db=new PGlite();
 const q=async(sql,args=[]) => (await db.query(sql,args)).rows;
 const scalar=async(sql,args=[])=>Object.values((await q(sql,args))[0])[0];
 let checks=0;
 function check(actual,expected,label){assert.deepEqual(actual,expected,label);console.log('PASS',label);checks++;}
 try {
 await db.exec(fs.readFileSync('tests/fixtures/hosting-base.sql','utf8'));
 for(const name of ['202611230001_guided_rooms.sql','202611230002_host_fallback.sql','202611230003_attendance_release_gate.sql','202611230004_attendance_events.sql','202611290001_hosting_email_worker.sql'])await db.exec(fs.readFileSync(`supabase/migrations/${name}`,'utf8'));
 console.log('PASS migrations on minimal fixture');checks++;
 const user=randomUUID(), other=randomUUID();
 await q("insert into auth.users(id,email,email_confirmed_at) values($1,'test@example.invalid',now()),($2,'other@example.invalid',now())",[user,other]);
 const start=new Date(Date.now()-3*3600000), end=new Date(+start+3300000);
 const ids=[];
 for(let i=0;i<6;i++){const id=randomUUID();ids.push(id);await q('insert into sessions(id,starts_at,ends_at) values($1,$2,$3)',[id,start,end]);await q('insert into bookings(user_id,session_id) values($1,$2)',[user,id]);}
 const event=async(i,sid,type,seconds,id=randomUUID())=>{await q('select record_attendance_event($1,$2,$3,$4,$5,$6,$7)',[id,type,ids[i],user,`room-${i}`,sid,new Date(+start+seconds*1000)]);return id;};
 await event(0,'first','participant_left',2400);
 check(await scalar('select pending_connections from reconciled_attendance where session_id=$1',[ids[0]]),1,'out-of-order leave remains pending');
 const join=await event(0,'first','participant_joined',0);
 await event(0,'first','participant_joined',0,join);
 check(await scalar('select verified_seconds from reconciled_attendance where session_id=$1',[ids[0]]),2400,'duplicate does not add seconds');
 await event(0,'overlap','participant_joined',1200);await event(0,'overlap','participant_left',3000);
 check(await scalar('select verified_seconds from reconciled_attendance where session_id=$1',[ids[0]]),3000,'overlapping reconnects union');
 for(let i=1;i<4;i++){await event(i,'p','participant_joined',-60);await event(i,'p','participant_left',2400);}
 check(await scalar('select count(*)::int from hosting_eligibility'),0,'gate closed prevents unlock');
 await q('update attendance_release_gate set validated=true');
 await event(3,'p','participant_joined',-60,await scalar("select event_id from attendance_events where session_id=$1 and event_type='participant_joined'",[ids[3]]));
 check(await scalar('select count(*)::int from hosting_eligibility'),0,'four qualifying sessions do not unlock');
 await event(4,'p','participant_joined',-60);await event(4,'p','participant_left',2400);
 check(await scalar('select count(*)::int from hosting_eligibility'),1,'five sessions unlock once');
 check(await scalar('select count(*)::int from hosting_notification_outbox'),1,'one notification per user');
 await event(5,'short','participant_joined',0);await event(5,'short','participant_left',2399);
 check(await scalar('select count(*)::int from reconciled_attendance where verified_seconds>=2400'),5,'under forty minutes does not qualify');
 await event(5,'return','participant_joined',3000);await event(5,'return','participant_left',3001);
 check(await scalar('select verified_seconds from reconciled_attendance where session_id=$1',[ids[5]]),2400,'offline gap excluded; separate visits total exactly forty minutes');
 await assert.rejects(()=>event(5,'return','participant_left',3001),/ATTENDANCE_EVENT_CONFLICT/);
 check(await scalar('select verified_seconds from reconciled_attendance where session_id=$1',[ids[5]]),2400,'repeated leave with new event id does not double count');
 check(await scalar('select count(*)::int from hosting_notification_outbox'),1,'sixth qualifying session does not notify again');
 const template={from:'test@example.invalid',subject:'Test',text:'Test body'};
 const claim=async(t=template)=>scalar('select claim_hosting_email($1)',[t]);
 const job=await claim();
 check(job.payload.to,'test@example.invalid','recipient comes from verified auth account');
 check(await claim(),null,'active lease prevents duplicate claim');
 await q("update hosting_notification_outbox set lease_until=now()-interval '1 second'");
 const retry=await claim({...template,text:'Changed text'});
 check(retry.payload,job.payload,'retry payload frozen');check(retry.delivery_id,job.delivery_id,'retry key stable');
 check(await scalar('select finish_hosting_email($1,$2,$3,$4,$5)',[user,job.lease_id,'old',null,false]),false,'stale lease cannot acknowledge');
 check(await scalar('select finish_hosting_email($1,$2,$3,$4,$5)',[user,retry.lease_id,'mock-provider-id',null,false]),true,'current lease acknowledges provider acceptance');
 check(await claim(),null,'accepted job is not sent again');
 await q("update hosting_notification_outbox set sent_at=null,first_attempt_at=now()-interval '24 hours'");
 check(await claim(),null,'expired idempotency window stops retry');
 check(await scalar('select needs_review from hosting_notification_outbox'),true,'uncertain expired job flagged for review');
 await db.exec('set role authenticated');
 await assert.rejects(()=>q('select claim_hosting_email($1)',[template]),/permission denied/);checks++;console.log('PASS authenticated cannot claim emails');
 await db.exec('reset role');
 await q("select set_config('request.jwt.claim.sub',$1,false)",[other]);
 await db.exec('set role authenticated');
 check(await scalar('select count(*)::int from reconciled_attendance'),0,'RLS hides other account attendance');
 await db.exec('reset role');
 await q('delete from auth.users where id=$1',[user]);
 check(await scalar('select count(*)::int from hosting_notification_outbox'),0,'account deletion removes email job');
 console.log(`${checks} checks passed; minimal local fixture only, no network or email.`);
 }finally{await db.close();}
})().catch(e=>{console.error(e.message);process.exitCode=1});
