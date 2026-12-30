const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const compile=p=>ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
const shared={};vm.runInNewContext(compile('lib/moderation/shared.ts'),{exports:shared});
function setup({auth=true,peers=true,emailFailure=false,sqlError=null}={}){
 const calls=[],api={};const input={requestId:'00000000-0000-4000-8000-000000000001',sessionId:'00000000-0000-4000-8000-000000000002',targetId:'00000000-0000-4000-8000-000000000003',category:'threat',description:'test'};
 const db={rpc:async(name,args)=>{calls.push([name,args]);return {data:{id:'case',report_number:'R-00023'},error:sqlError};}};
 vm.runInNewContext(compile('app/api/reports/route.ts'),{exports:api,require:name=>({'@/lib/moderation/shared':shared,'@/lib/moderation/server':{authenticated:async()=>{if(!auth)throw Error('AUTH_REQUIRED');return {db,user:{id:'reporter'}};},body:async()=>input,reply:(data,status=200)=>({data,status}),failure:e=>({status:403,data:{error:e.message}}),serviceDb:()=>db,videoService:()=>({listParticipants:async()=>peers?[{identity:'reporter',state:2},{identity:input.targetId,state:2}]:[]})},'@/lib/moderation/email':{deliverModerationEmail:async()=>{calls.push(['email']);if(emailFailure)throw Error('provider down');}}})[name]});
 return{calls,run:()=>api.POST({})};
}
test('verified simultaneous LiveKit snapshot precedes SQL submit; email failure never loses committed case',async()=>{const h=setup({emailFailure:true}),r=await h.run();assert.equal(r.status,201);assert.deepEqual(h.calls.map(x=>x[0]),['record_moderation_copresence','submit_report','email']);assert.equal(Object.hasOwn(r.data,'reporter_id'),false);});
test('missing live presence does not invent evidence; SQL authoritative denial propagates',async()=>{const h=setup({peers:false,sqlError:{message:'NO_SHARED_PRESENCE'}});assert.equal((await h.run()).status,403);assert.deepEqual(h.calls.map(x=>x[0]),['submit_report']);});
test('unauthenticated requests never inspect room or submit',async()=>{const h=setup({auth:false});assert.equal((await h.run()).status,403);assert.equal(h.calls.length,0);});
