const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'), vm=require('node:vm'), ts=require('typescript');
const api={};
const saved=new Map();
vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/roomAudio.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2020}}).outputText,{exports:api,sessionStorage:{getItem:k=>saved.get(k)}});
function run(detector,from,to,volume){let fired=false;for(let t=from;t<=to;t+=100)fired=detector.sample(volume,t)||fired;return fired;}
test('continuous sound triggers after 5s, not before',()=>{const d=new api.BackgroundSoundDetector();assert.equal(run(d,100,5000,.2),false);assert.equal(d.sample(.2,5100),true);});
test('3 distinct 0.5s sounds trigger, one continuous event is not counted 3 times',()=>{const d=new api.BackgroundSoundDetector();assert.equal(run(d,100,600,.2),false);run(d,700,1100,0);assert.equal(run(d,1200,1700,.2),false);run(d,1800,2200,0);assert.equal(run(d,2300,2800,.2),true);const continuous=new api.BackgroundSoundDetector();assert.equal(run(continuous,100,4000,.2),false);});
test('brief keyboard clicks and quiet sound do not trigger',()=>{const d=new api.BackgroundSoundDetector();let triggered=false;for(let t=100;t<30000;t+=100)triggered=d.sample(t%1000<200?.3:.01,t)||triggered;assert.equal(triggered,false);});
test('old sound events expire and suspended tabs do not count missing samples',()=>{const d=new api.BackgroundSoundDetector();run(d,100,600,.2);run(d,700,17000,0);assert.equal(run(d,17100,17600,.2),false);run(d,17700,18000,0);assert.equal(run(d,18100,18600,.2),false);const suspended=new api.BackgroundSoundDetector();suspended.sample(.2,100);assert.equal(suspended.sample(.2,6100),false);});
test('sharing restores only focus local mutes and survives remount by stable session/user keys',()=>{saved.set('room:1:user:B',JSON.stringify({'user:A':'focus','user:C':'session'}));const loaded=api.readLocalMutes('room:1:user:B');assert.equal(loaded['user:A'],'focus');const restored=api.restoreFocusMutes(loaded);assert.equal(restored['user:A'],undefined);assert.equal(restored['user:C'],'session');assert.equal(api.readLocalMutes('room:2:user:B')['user:A'],undefined);assert.equal(api.restoreFocusMutes(restored)['user:C'],'session');});
