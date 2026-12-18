import test from 'node:test';
import assert from 'node:assert/strict';
import {importProject,addExam,parseProjectExam,beginProjectExam} from '../services/projectWorkflow.ts';
import {progressChange,alreadySynced} from '../services/progressSync.ts';
import {fixture} from './fixtures.ts';

function setup(){
  const e=parseProjectExam(fixture());
  const p=importProject({name:'Synthetic',blueprint:[]},'owner','cloud',true);
  const sent=beginProjectExam(addExam(p,e),e,10000,true);
  sent.cloudSyncedAt='2026-01-01T00:00:00.000Z';
  sent.lastModified='2026-01-01T00:00:01.000Z';
  sent.activeExam.userAnswers={1:'B'};
  sent.activeExam.step={checked:1,at:0};
  const stamp='2026-01-01T00:00:03.000Z';
  const saved={...structuredClone(sent),cloudSyncedAt:stamp,lastModified:stamp};
  const next={...sent,lastModified:'2026-01-01T00:00:02.000Z',activeExam:{...sent.activeExam,step:{checked:1,at:1}}};
  return {sent,saved,next};
}
test('next click during an in-flight save keeps the position and uses a small progress write',()=>{
  const {sent,saved,next}=setup();
  assert.equal(progressChange(next,saved),null);
  assert.deepEqual(progressChange(next,saved,sent),{userAnswers:{1:'B'},flaggedQuestions:[],step:{checked:1,at:1}});
  assert.equal(progressChange(structuredClone(next),saved,sent),null);
  assert.equal(progressChange({...next,userId:'another'},saved,sent),null);
  assert.equal(progressChange({...next,name:'Renamed'},saved,sent),null);
  assert.equal(progressChange({...next,lastModified:sent.lastModified},saved,sent),null);
});
test('a merged cloud snapshot never authorizes dropping unseen answers, flags or bank edits',()=>{
  const {sent,saved,next}=setup();
  for (const patch of [{flaggedQuestions:[1]},{userAnswers:{1:'B',2:'B'}}]){
    assert.equal(progressChange(next,{...saved,activeExam:{...saved.activeExam,...patch}},sent),null);
  }
  assert.equal(progressChange(next,{...saved,name:'Remote change'},sent),null);
  assert.equal(progressChange({...next,activeExam:{...next.activeExam,userAnswers:{1:'C'}}},saved,sent),null);
  assert.equal(progressChange({...next,activeExam:{...next.activeExam,step:{checked:0,at:0}}},saved,sent),null);
});
test('only a confirmed device copy skips an unchanged cloud read',()=>{
  const {saved}=setup();
  const pg='2026-01-01T00:00:03+00:00';
  assert.equal(alreadySynced(saved,pg),true);
  assert.equal(alreadySynced({...saved,syncPending:true},pg),false);
  assert.equal(alreadySynced({...saved,lastModified:'2026-01-01T00:00:04.000Z'},pg),false);
});
