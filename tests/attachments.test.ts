import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './fixtures.ts';
import {importProject, parseProjectExam, projectShare} from '../services/projectWorkflow.ts';

const hash='a'.repeat(64);
const pixel={mime:'image/png',payload:'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII='};
const exam={...fixture(),format:'medexam-exam',attachments:[{label:'Sheet',text:'Units'},{label:'Plot',figureSha256:hash}]};
const packet={format:'medexam-project',version:1,storageMode:'local',name:'Demo',blueprint:[],savedExams:[exam],practiceFigures:{[hash]:pixel}};

test('reference sheets and images survive a clean import and recovery without entering default shares',()=>{
  const p=importProject(packet,'local','local');
  assert.deepEqual(p.savedExams?.[0].attachments,exam.attachments);
  assert.deepEqual(p.practiceFigures,packet.practiceFigures);
  assert.equal(p.allowOnlineAI,false);
  assert.equal(p.examHistory.length,0);
  const share=projectShare(p);
  assert.deepEqual(share.savedExams,[]);
  assert(!('practiceFigures' in share));
  const copy=importProject({format:'medexam-project-backup',project:p},'local','local');
  assert.deepEqual(copy.practiceFigures,p.practiceFigures);
  assert.notEqual(copy.id,p.id);
});
test('case-only images are available without any exam reference sheets',()=>{
  const item={...exam.questions[0],figureSha256:hash};
  const p=importProject({...packet,savedExams:[{...exam,attachments:undefined,questions:[item]}]},'device','local');
  assert.deepEqual(p.practiceFigures,packet.practiceFigures);
  assert.equal(p.savedExams?.[0].questions[0].personalSource,true);
});
test('reject empty, malformed, oversized or unrelated attachments',()=>{
  for(const attachments of [[{label:'Blank'}],[{label:'Bad',figureSha256:'oops'}],Array(13).fill({label:'Text',text:'long'})]){
    assert.throws(()=>parseProjectExam({...exam,attachments}));
  }
  for(const practiceFigures of [{[hash]:{...pixel,mime:'image/svg+xml'}},{[hash]:{...pixel,payload:'data:image/png;base64,AA=='}},{['f'.repeat(64)]:pixel}]){
    assert.throws(()=>importProject({...packet,practiceFigures},'local','local'));
  }
});
