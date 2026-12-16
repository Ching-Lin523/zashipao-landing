const {test}=require('node:test');
const assert=require('node:assert/strict');
const fs=require('node:fs'),vm=require('node:vm'),ts=require('typescript');
const exportsObj={};
vm.runInNewContext(ts.transpileModule(fs.readFileSync('lib/landingTopics.ts','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS}}).outputText,{exports:exportsObj});
const {landingTopic}=exportsObj;
test('legacy life topic resolves to the new label without changing source data',()=>{
 const room={id:'existing-room',title:'生活雜事'};
 assert.equal(landingTopic(room.title).id,'life');
 assert.equal(landingTopic(room.title).title,'生活雜事');
 assert.equal(room.title,'生活雜事');
 assert.equal(room.id,'existing-room');
});
test('topic filters distinguish the three existing labels and leave custom rooms uncategorized',()=>{
 assert.equal(landingTopic('學習與習慣').id,'learning');
 assert.equal(landingTopic('工作與求職').id,'work');
 assert.equal(landingTopic(' 生活大小事 ').id,'life');
 assert.equal(landingTopic('雜事房共同專注'),undefined);
 assert.equal(landingTopic('工作與求職分享會'),undefined);
});

test('updated room names retain homepage category filters',()=>{
 assert.equal(landingTopic('學習充電').id,'learning');
 assert.equal(landingTopic('工作推進').id,'work');
 assert.equal(landingTopic('各自做事').id,'general');
});

test('landing category copy matches the room creation options',()=>{
 const roomExports={};
 vm.runInNewContext(ts.transpileModule(fs.readFileSync('components/RoomTopicPicker.tsx','utf8'),{compilerOptions:{module:ts.ModuleKind.CommonJS,jsx:ts.JsxEmit.React}}).outputText,{exports:roomExports});
 assert.equal(JSON.stringify(exportsObj.landingTopics.map(({title,description})=>({title,description}))),JSON.stringify(roomExports.roomTopics));
});
