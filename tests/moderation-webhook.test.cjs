const {test}=require('node:test');
const assert=require('node:assert/strict');
const vm=require('node:vm');
const fs=require('node:fs');
const ts=require('typescript');
const code=ts.transpileModule(fs.readFileSync('app/api/video/webhook/route.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText;
function fixture({restricted=false,failed=null,type='participant_joined',invalid=false}={}){
 const calls=[];const event={event:type,id:'evt',createdAt:Math.floor(Date.now()/1000),room:{name:'session-00000000-0000-0000-0000-000000000001',sid:'RM'},participant:{identity:'00000000-0000-0000-0000-000000000002',sid:'PA'}};
 class Receiver{async receive(){if(invalid)throw Error();return event;}}
 class Service{async removeParticipant(...args){calls.push(['remove',...args]);if(failed==='remove')throw Error();}}
 class Response{constructor(_,options){this.status=options.status;}}
 const exports={};vm.runInNewContext(code,{exports,Date,process:{env:{ATTENDANCE_WEBHOOK_ENABLED:'true',LIVEKIT_API_KEY:'key',LIVEKIT_API_SECRET:'secret',LIVEKIT_URL:'wss://example.test',NEXT_PUBLIC_SUPABASE_URL:'https://example.test',SUPABASE_SERVICE_ROLE_KEY:'test'}},require:name=>({'next/server':{NextResponse:Response},'livekit-server-sdk':{WebhookReceiver:Receiver,RoomServiceClient:Service},'@supabase/supabase-js':{createClient:()=>({rpc:async(name,args)=>{calls.push([name,args]);return {error:failed===name?{}:null,data:name==='account_restriction'&&restricted?{action:'suspend_7'}:null};}})}})[name]});
 return {calls,run:()=>exports.POST({text:async()=>'',headers:{get:()=>''}})};
}
test('restricted join records attendance before checking and removing; normal join stays connected',async()=>{for(const restricted of [true,false]){const f=fixture({restricted});assert.equal((await f.run()).status,204);assert.deepEqual(f.calls.slice(0,2).map(c=>c[0]),['record_attendance_event','account_restriction']);assert.equal(f.calls.some(c=>c[0]==='remove'),restricted);}});
test('leave records attendance without restriction lookup; invalid signature never writes',async()=>{const f=fixture({type:'participant_left'});assert.equal((await f.run()).status,204);assert.equal(f.calls.length,1);const invalid=fixture({invalid:true});assert.equal((await invalid.run()).status,401);assert.equal(invalid.calls.length,0);});
test('attendance, restriction lookup and removal failures remain retryable',async()=>{for(const failed of ['record_attendance_event','account_restriction','remove']){const f=fixture({restricted:true,failed});assert.equal((await f.run()).status,503);}});
