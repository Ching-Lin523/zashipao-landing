// Isolated React hook scheduling simulation, not a three-party media test.
const {test}=require('node:test'),assert=require('node:assert/strict'),fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const compile=p=>ts.transpileModule(fs.readFileSync(p,'utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
function harness(stored=new Map(),user='A',session='one'){
 let slots=[],i=0,jobs=[],dirty=false,ended=false,output;
 const react={useState(initial){const n=i++;if(!(n in slots))slots[n]={v:initial};return [slots[n].v,v=>{slots[n].v=typeof v==='function'?v(slots[n].v):v;dirty=true;}];},useCallback(fn){i++;return fn;},useEffect(fn,deps){const n=i++;if(!slots[n]||deps.some((v,j)=>v!==slots[n].deps[j])){slots[n]={deps};jobs.push(fn);}}};
 const exports={};vm.runInNewContext(compile('components/moderation/useSafetyHidden.ts'),{exports,require:()=>react,sessionStorage:{getItem:k=>stored.get(k),setItem:(k,v)=>stored.set(k,v),removeItem:k=>stored.delete(k)}});
 const render=()=>{let n=0;do{dirty=false;i=0;output=exports.useSafetyHidden(session,user,ended);const q=jobs;jobs=[];q.forEach(f=>f());if(++n>10)throw Error('render loop');}while(dirty);return output;};
 return{render,end(){ended=true;return render();},get state(){return output;}};
}
test('safety hidden persists across reconnect and sharing; scoped to listener/session, removed at session end',()=>{
 const stored=new Map(),h=harness(stored);h.render();h.state.change('B',{audio:true,video:true});h.render();assert.equal(h.state.peers.B.audio,true);
 const rejoin=harness(stored);rejoin.render();assert.equal(rejoin.state.peers.B.video,true);for(let i=0;i<10;i++)rejoin.render();assert.equal(rejoin.state.peers.B.audio,true);
 assert.equal(harness(stored,'C').render().peers.B,undefined);assert.equal(harness(stored,'A','two').render().peers.B,undefined);
 rejoin.end();assert.equal(harness(stored).render().peers.B,undefined);
});
test('manual video restore does not restore safety-muted audio until explicitly restored',()=>{const h=harness();h.render();h.state.change('B',{video:true,audio:true});h.render();h.state.change('B',{video:false,audio:true});h.render();assert.equal(h.state.peers.B.audio,true);h.state.change('B',{video:false,audio:false});assert.equal(h.render().peers.B.audio,false);});
test('report schema rejects forged category, oversized text, missing other and invalid identifiers',()=>{
 const api={};vm.runInNewContext(compile('lib/moderation/shared.ts'),{exports:api});const x={requestId:'00000000-0000-4000-8000-000000000001',sessionId:'00000000-0000-4000-8000-000000000002',targetId:'00000000-0000-4000-8000-000000000003',category:'other',description:'隔離測試'};
 assert.equal(api.validReport(x),true);for(const change of [{category:'constructor'},{category:'__proto__'},{description:''},{description:'字'.repeat(501)},{description:'a\u0001'},{targetId:'bad'}])assert.equal(api.validReport({...x,...change}),false);
 assert.equal(api.severityFor.spam,'P1');assert.equal(api.severityFor.threat,'P0');
});
