import test from 'node:test';
import assert from 'node:assert/strict';
import { addExam, beginProjectExam, submitProjectExam, importProject, parseProjectExam, projectShare, validateGeneratedQuestions } from '../services/projectWorkflow.ts';
import { correct, checked, pick, validResponse, keyLabel, answerLabel } from '../services/responses.ts';

const one = {id:1, personalSource:true, figureSha256:'a'.repeat(64), vignette:'Study the chart.', leadIn:'Choose all.', options:{A:'One',B:'Two',C:'Three',D:'Four',E:'Five'}, correctAnswer:'AE', responseType:'multiple',explanation:'The two extremes.',metadata:{losTested:['Example'],cluster:'Test',cognitiveLevel:'1.3',subtype:'test'}};
const two = {...one,id:2,figureSha256:undefined,options:{},leadIn:'Give three labels.',responseType:'text',correctAnswer:'rapid',alternatives:['slow','steady','variable','other'],requiredEntries:3};
const three = {...two,id:3,leadIn:'Give one label.',correctAnswer:'A and B',alternatives:['A, B'],requiredEntries:undefined};
const exam = parseProjectExam({examId:'unit-test',questions:[one,two,three]});
const [multi,list,text]=exam.questions;

test('multi-select stores a sorted unique set and requires the entire key',()=>{
  let answer=pick(multi,undefined,'E');
  assert.equal(correct(multi,answer),false);
  answer=pick(multi,answer,'A');
  assert.equal(answer,'AE');
  assert.equal(correct(multi,answer),true);
  assert.equal(checked(multi,answer,'E'),true);
  assert.equal(checked(multi,answer,'D'),false);
  assert.equal(keyLabel(multi),'A, E');
  assert.equal(answerLabel(multi,answer),'A. One · E. Five');
  assert.equal(pick(multi,pick(multi,answer,'A'),'E'),'');
  for(const bad of ['AEA','EA','AG','',null,' '])assert.equal(validResponse(multi,bad),false);
});

test('typed answers distinguish alternatives from required distinct entries',()=>{
  for (const value of ['rapid, slow, steady','variable; rapid and OTHER.', 'Slow, VARIABLE, rapid'])assert.ok(correct(list,value));
  for (const value of [undefined,'steady', 'rapid, rapid, slow','rapid, slow, unknown','steady,rapid,other,slow'])assert.equal(correct(list,value),false);
  assert.ok(correct(text,' a AND  b. '));
  assert.ok(correct(text,'A, B'));
  assert.ok(!correct(text,'a'));
});

test('project backups preserve the score and figure reference, project shares omit the source exam',()=>{
  const base=importProject({name:'Tables',blueprint:[],learningObjectivesFiles:[],referenceTotalQuestions:3},'local','local');
  const p=beginProjectExam(addExam(base,exam),exam);
  p.activeExam.userAnswers={1:'AE',2:'steady, rapid, slow',3:'A, B'};
  const restore=(project:typeof p)=>importProject({format:'medexam-project-backup',project},'local','local');
  const result=restore(submitProjectExam(restore(p)));
  assert.equal(result.examHistory[0].score,3);
  assert.equal(result.savedExams![0].questions[0].figureSha256,one.figureSha256);
  assert.equal(result.savedExams![0].questions[1].requiredEntries,3);
  assert.equal(projectShare(result,true,true).savedExams.length,0);
  assert.throws(()=>validateGeneratedQuestions([one]));
  for(const q of [{...one,correctAnswer:'AA'}, {...one,figureSha256:'url'}, {...two,requiredEntries:6}, {...one,requiredEntries:2}, {...two,alternatives:['a','A']}])assert.throws(()=>parseProjectExam([q]));
});
