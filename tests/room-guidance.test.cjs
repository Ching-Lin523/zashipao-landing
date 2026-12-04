const {test}=require('node:test');
const assert=require('node:assert/strict');
const ts=require('typescript'),fs=require('node:fs'),vm=require('node:vm');
const output={};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/roomGuidance.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports:output});
const start='2026-12-03T10:00:00Z',at=minutes=>Date.parse(start)+minutes*60000;
for(const [duration,focus] of [[55,47],[18,10],[15,7]]) test(`${duration} minute room follows real end time`,()=>{
 const end=new Date(at(duration)).toISOString();
 assert.deepEqual(Array.from(output.roomTiming(start,end).minutes),[3,focus,5]);
 assert.equal(output.roomPhase(start,at(2.99),end),'opening');
 assert.equal(output.roomPhase(start,at(3),end),'focus');
 assert.equal(output.roomPhase(start,at(duration-5),end),'sharing');
 assert.equal(output.roomPhase(start,at(duration-1),end),'closing');
 assert.equal(output.roomPhase(start,at(duration),end),'ended');
});
for (const duration of [5, 11, 14.99]) test(`${duration} minute quick test reaches every phase`,()=>{
 const end=new Date(at(duration)).toISOString(), t=output.roomTiming(start,end);
 assert.equal(t.quickTest,true);
 assert.ok(Math.abs(t.minutes.reduce((a,b)=>a+b,0)-duration)<0.00001);
 assert.equal(output.roomPhase(start,at(0),end),'opening');
 assert.equal(output.roomPhase(start,t.openingEnd,end),'focus');
 assert.equal(output.roomPhase(start,t.sharingStart,end),'sharing');
 assert.equal(output.roomPhase(start,Date.parse(end)-10000,end),'closing');
 assert.equal(output.roomPhase(start,Date.parse(end),end),'ended');
});
test('15 minute threshold stays standard and tiny tests retain sharing',()=>{
 assert.equal(output.roomTiming(start,new Date(at(15)).toISOString()).quickTest,false);
 const end=new Date(at(0.5)).toISOString(),t=output.roomTiming(start,end);
 assert.equal(output.roomPhase(start,t.sharingStart,end),'sharing');
 assert.ok(t.closingSeconds<10);
});
