import test from 'node:test';
import assert from 'node:assert/strict';
import { attachReviewSources } from '../services/reviewSources.ts';
import { questionSources } from '../services/generationPrompt.ts';

const project:any={registry:{topics:{x:{}},objectives:{}},allowOnlineAI:false,
  learningObjectivesFiles:[],blueprint:[{id:'a',files:[]}],examHistory:[{score:42}],savedExams:[{}]};
const source={id:'s1',type:'txt',topicIds:['x'],name:'Teaching material',content:'A short text.'};
const pack=(overrides={})=>JSON.stringify({format:'medexam-review-sources',version:1,allowOnlineAI:true,
  savedExams:[],sections:[{id:'a',files:[{...source,...overrides}]}]});

test('a review pack adds searchable text only and does not change AI consent or history',()=>{
  const result=attachReviewSources(project,pack());
  assert.equal(result.allowOnlineAI,false);
  assert.equal(result.examHistory,project.examHistory);
  assert.equal(result.savedExams,project.savedExams);
  assert.equal(project.blueprint[0].files.length,0);
  assert.equal(questionSources(result,{metadata:{topicId:'x'}} as any)[0].content,source.content);
  assert.throws(()=>attachReviewSources(result,pack()),/No new sources/);
});
test('a foreign or invalid source pack is rejected as a unit',()=>{
  for (const fields of [{topicIds:['unrelated']},{topicIds:['__proto__']},{content:'\0'},{type:'url'}]) {
    assert.throws(()=>attachReviewSources(project,pack(fields)),/invalid/);
  }
});
