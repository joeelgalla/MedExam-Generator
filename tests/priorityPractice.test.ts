import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './fixtures.ts';
import {PRIORITY_ID,priorityPlan,startPriority,priorityAttachments,priorityOverview,coveredPriority} from '../services/priorityPractice.ts';
import {moveStep,stepView} from '../services/answerFeedback.ts';
import {importProject,beginProjectExam,projectShare,submitProjectExam} from '../services/projectWorkflow.ts';
import {mergeProjectCopies} from '../services/projectMerge.ts';
import {attemptReview,latestAttemptByExam} from '../services/examStatus.ts';

function setup() {
  const savedExams=['left','right'].map((id,i)=>{
    const ex=fixture();
    const questions=ex.questions.map((q,j)=>({...q,personalSource:true,metadata:{
      ...q.metadata,itemId:id+j,caseId:j===1?undefined:'related-shared'}}));
    const studyPriority=Object.fromEntries(questions.map((q,j)=>[q.metadata.itemId,{rank:[[5,3,6],[2,1,6]][i][j],tags:['source1','source2']}]));
    return {...ex,format:'medexam-exam',examId:id,questions,studyPriority,attachments:[{label:'Same chart',text:'Reference'}]};
  });
  return importProject({name:'Test',blueprint:[],savedExams},'user','local');
}

test('mixes ranked private exams only, retaining linked order, stable IDs and distinct frozen case labels',()=>{
  const p=setup();
  const before=JSON.stringify(p);
  const {activeExam:a}=startPriority(p);
  assert.deepEqual(a.questions.map(q=>q.metadata.itemId),['right1','right0','right2','left1','left0','left2']);
  assert.deepEqual(a.questions.map(q=>q.id),[1,2,3,4,5,6]);
  assert.equal(a.step?.at,0);
  assert.deepEqual(priorityAttachments(p.savedExams),[{label:'Same chart',text:'Reference'}]);
  assert.equal(priorityPlan(p,true)?.questions.length,4);
  assert.equal(before,JSON.stringify(p));
  assert.equal(JSON.stringify(a.questions).includes('source2'),false);
  assert.equal(JSON.stringify(projectShare(p,true,true)).includes('source2'),false);
  const locked=moveStep({...a,step:{at:1,checked:1},userAnswers:{2:'B'}},'check');
  assert.equal(stepView(locked)?.reveal,false);
  const done=moveStep({...locked,userAnswers:{2:'B',3:'B'}},'check');
  assert.equal(stepView(done)?.reveal,true);
  assert.equal(stepView(done)?.end,2);
});

test('switch saves the locked original and skips mastered questions only, retains errors and flags',()=>{
  let p=setup();
  p=beginProjectExam(p,p.savedExams![1],1500,true);
  const old=p.activeExam;
  old.userAnswers={1:'B',2:'B',3:'B'};
  old.step={at:2,checked:3};
  const local=startPriority(p);
  const saved=mergeProjectCopies(local,p,p);
  assert.equal(saved.activeExam.examId,PRIORITY_ID);
  assert.deepEqual(saved.archivedExams,[old]);
  assert.equal(saved.activeExam.questions.length,3);
  assert.equal(saved.examHistory.length,0);
  assert.equal(saved.savedExams!.length,2);
  const other=structuredClone(p);
  other.activeExam.userAnswers[2]='A';
  assert.throws(()=>mergeProjectCopies(local,other,p),/different unfinished/);
  old.userAnswers[2]='A';
  old.flaggedQuestions=[1];
  assert.equal(priorityPlan(p)?.questions.length,6);
  old.step=undefined;
  old.flaggedQuestions=[];
  assert.equal(priorityPlan(p)?.questions.length,6);
});

test('priority grade, saved history, original labels and locked position survive private backup',()=>{
  const p=startPriority(setup(),true);
  p.activeExam.step={at:3,checked:4};
  p.activeExam.userAnswers={1:'B',2:'A',3:'B',4:'B'};
  const copy=importProject({format:'medexam-project-backup',project:p},'user','local');
  assert.deepEqual(copy.activeExam.step,p.activeExam.step);
  assert.deepEqual(copy.savedExams![0].studyPriority,p.savedExams![0].studyPriority);
  const done=submitProjectExam(copy);
  const a=attemptReview(done,done.examHistory[0].id)!;
  assert.equal(a.attempt.score,3);
  assert.equal(a.attempt.totalQuestions,4);
  assert.equal(a.exam.title,'High priority first');
  assert.equal(latestAttemptByExam(done).has('left'),false);
  assert.deepEqual(priorityPlan(done,true)?.questions.map(q=>q.metadata.itemId),['right0','right2']);
});

test('rejects unknown items, invalid ranks or missing labels without affecting ordinary projects',()=>{
  const p=setup();
  const bank=p.savedExams![0];
  for(const bad of [{rank:0,tags:['test']},{rank:1,tags:[]},{rank:2,tags:[null]}]) {
    const data={...bank,studyPriority:{...bank.studyPriority,left0:bad}};
    assert.throws(()=>importProject({name:'Invalid',blueprint:[],savedExams:[data]},'user','local'));
  }
  assert.equal(priorityPlan({...p,savedExams:[]}),null);
});

test('a completed larger selection supersedes its empty subset without erasing the snapshot or the grade',()=>{
  const source=setup();
  const stale=startPriority(source,true).activeExam;
  const before=startPriority(source);
  before.activeExam.step={checked:6,at:5};
  before.activeExam.userAnswers={1:'B',2:'A',3:'B',4:'B',5:'B',6:'B'};
  const p={...submitProjectExam(before),activeExam:stale};
  assert.equal(coveredPriority(p,stale),true);
  const view=priorityOverview(p);
  assert.equal(view.activeExam.questions.length,0);
  assert.equal(p.activeExam,stale);
  assert.deepEqual(view.archivedExams,[stale]);
  const mixed=startPriority(p,true);
  assert.deepEqual(mixed.activeExam.questions.map(q=>q.metadata.itemId),['right0','right2']);
  assert.equal(coveredPriority(mixed,mixed.activeExam),false);
  const merged=mergeProjectCopies(mixed,p,p);
  assert.deepEqual(merged.archivedExams,[stale]);
  assert.equal(merged.examHistory[0].score,5);
  assert.equal(merged.savedExams!.length,2);
  for(const a of [{...stale,step:{at:0,checked:1}},{...stale,userAnswers:{1:'B'}},
    {...stale,flaggedQuestions:[1]},{...stale,questions:stale.questions.map(q=>({...q,leadIn:'Changed'}))}]) {
    assert.equal(coveredPriority(p,a),false);
  }
});

test('new questions exclude graded mistakes, flags and checked answers but retain unanswered and tentative parts',()=>{
  const recent=startPriority(setup(),true);
  recent.activeExam.step={at:3,checked:4};
  recent.activeExam.userAnswers={1:'B',2:'A',3:'B',4:'B'};
  recent.activeExam.flaggedQuestions=[1];
  const p=submitProjectExam(recent);
  const partial=beginProjectExam(p,p.savedExams![0],1500,true);
  partial.activeExam.userAnswers={1:'A',3:'B'};
  partial.activeExam.step={at:1,checked:1};
  const snapshot=structuredClone(partial);
  assert.deepEqual(priorityPlan(partial)?.byBank.map(b=>[b.total,b.fresh.length]),[[3,1],[3,0]]);
  const selected=startPriority(partial,{newFrom:'left'});
  assert.deepEqual(selected.activeExam.questions.map(q=>[q.id,q.metadata.itemId]),[[1,'left2']]);
  assert.deepEqual(selected.activeExam.step,{checked:0,at:0});
  assert.deepEqual(selected.archivedExams,[partial.activeExam]);
  assert.deepEqual(selected.examHistory,partial.examHistory);
  assert.deepEqual(partial,snapshot);
  for(const newFrom of ['right','invalid'])assert.throws(()=>startPriority(partial,{newFrom}),/No remaining/);
});

test('a new checked answer not yet synced is preserved on switch but a different remote edit still conflicts',()=>{
  let p=setup();
  p=beginProjectExam(p,p.savedExams![0],1500,true);
  const remote=structuredClone(p);
  p.activeExam.userAnswers={1:'B'};
  p.activeExam.step={at:1,checked:1};
  const local=startPriority(p);
  const swapped=mergeProjectCopies(local,remote,remote);
  assert.deepEqual(swapped.archivedExams![0].userAnswers,{1:'B'});
  assert.equal(swapped.activeExam.examId,PRIORITY_ID);
  const fromOtherDevice=structuredClone(remote);
  fromOtherDevice.activeExam.userAnswers={1:'C'};
  assert.throws(()=>mergeProjectCopies(local,fromOtherDevice,remote),/different unfinished/);
});
