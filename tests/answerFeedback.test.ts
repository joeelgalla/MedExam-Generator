import test from 'node:test';
import assert from 'node:assert/strict';
import {fixture} from './fixtures.ts';
import {pendingItems,caseOrder,moveStep,stepView,enterSteps} from '../services/answerFeedback.ts';
import {importProject,parseProjectExam,beginProjectExam,submitProjectExam} from '../services/projectWorkflow.ts';
import {mergeProjectCopies} from '../services/projectMerge.ts';

function start(each=true) {
  const exam=parseProjectExam(fixture());
  return beginProjectExam(importProject({name:'Demo',blueprint:[],savedExams:[exam]},'local','local'),exam,10000,each);
}

test('full test keeps timer and can switch with its current answer',()=>{
  const p=start(false);
  const a=p.activeExam;
  assert.ok(a.endsAt);
  assert.equal(stepView(a),null);
  a.userAnswers[1]='B';
  const s=enterSteps(a);
  assert.equal(s.endsAt,undefined);
  assert.equal(stepView(s)?.reveal,false);
  assert.equal(moveStep(s,'check').userAnswers[1],'B');
  assert.equal(submitProjectExam(p).examHistory[0].score,1);
});

test('one at a time locks blanks explicitly and grades once at the end',()=>{
  const p=start();
  let a=p.activeExam;
  assert.equal(a.endsAt,undefined);
  assert.equal(moveStep(a,'next'),a);
  assert.equal(moveStep(a,'check'),a);
  assert.equal(submitProjectExam(p),p);
  a=moveStep(a,'blank');
  assert.ok(stepView(a)?.reveal);
  assert.equal(moveStep(a,'check'),a);
  a=moveStep(a,'next');
  a.userAnswers[2]='B';
  a.flaggedQuestions.push(2);
  assert.equal(moveStep(a,'blank'),a);
  a=moveStep(a,'check');
  const restored=importProject({format:'medexam-project-backup',project:{...p,activeExam:a}},'local','local');
  assert.deepEqual(restored.activeExam.step,a.step);
  assert.equal(stepView(moveStep(restored.activeExam,'back'))?.at,0);
  assert.ok(stepView(restored.activeExam)?.reveal);
  a=moveStep(a,'next');
  a.userAnswers[3]='A';
  a=moveStep(a,'check');
  const done=submitProjectExam({...p,activeExam:a});
  assert.equal(done.examHistory[0].score,1);
  assert.deepEqual(done.examHistory[0].flaggedQuestions,[2]);
  assert.equal(stepView(done.activeExam),null);
  assert.equal(submitProjectExam(done),done);
  assert.equal(beginProjectExam(done,done.savedExams![0]).activeExam.step,undefined);
  assert.throws(()=>importProject({format:'medexam-project-backup',project:{...p,activeExam:{...a,step:{checked:2,at:3}}}},'local','local'),/position/);
});

test('separated case parts cannot leak feedback and preserve original exam order',()=>{
  const p=start();
  let a=p.activeExam;
  a.questions[0].metadata.caseId='linked';
  a.questions[2].metadata.caseId='linked';
  assert.deepEqual(caseOrder(a.questions),[0,2,1]);
  a.userAnswers[1]='B';
  a=moveStep(a,'check');
  assert.equal(stepView(a)?.question.id,3);
  assert.equal(stepView(moveStep(a,'back'))?.reveal,false);
  a.userAnswers[3]='B';
  a=moveStep(a,'check');
  assert.equal(stepView(a)?.question.id,1);
  assert.ok(stepView(a)?.reveal);
  a=moveStep(a,'next');
  assert.ok(stepView(a)?.reveal);
  assert.equal(stepView(moveStep(a,'next'))?.question.id,2);
  assert.deepEqual(a.questions.map(q=>q.id),[1,2,3]);
});

test('a stale tab or later setting change cannot undo an explicit blank or unlock a seen question',()=>{
  const p=start(), b=structuredClone(p);
  b.activeExam=moveStep(b.activeExam,'blank');
  assert.equal(mergeProjectCopies(p,b).activeExam.step?.checked,1);
  p.activeExam.userAnswers[1]='A';
  assert.throws(()=>mergeProjectCopies(p,b),/checked answer/);
});

test('a shared original is guarded only for items still ahead in the current display order',()=>{
  let a=start().activeExam;
  a.questions[0].metadata.caseId='related-1';
  a.questions[2].metadata.caseId='related-1';
  const ids=a.questions.map(q=>q.metadata.itemId);
  assert.deepEqual([...pendingItems(a)],[ids[0],ids[2],ids[1]]);
  a.userAnswers[1]='B';
  a=moveStep(a,'check');
  assert.deepEqual([...pendingItems(a)],[ids[2],ids[1]]);
  a.userAnswers[3]='B';
  a=moveStep(a,'check');
  assert.deepEqual([...pendingItems(a)],[ids[1]]);
  assert.equal(pendingItems({...a,status:'completed'}).size,0);
  assert.equal(pendingItems(start(false).activeExam).size,0);
});
