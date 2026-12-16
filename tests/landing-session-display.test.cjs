const {test}=require('node:test');
const assert=require('node:assert/strict');
const ts=require('typescript'),fs=require('node:fs'),vm=require('node:vm');
const result={};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/landingSessionDisplay.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2021}}).outputText,{exports:result,Intl});
test('local and manually selected zones use distinct labels',()=>{
 assert.equal(result.landingTimeZoneLabel('America/Los_Angeles',false),'以下皆為你的當地時間（洛杉磯）');
 assert.equal(result.landingTimeZoneLabel('Asia/Taipei',true),'以下時間以台北時間顯示');
 assert.equal(result.landingTimeZoneLabel('America/Argentina/Buenos_Aires',true),'以下時間以Buenos Aires時間顯示');
});
