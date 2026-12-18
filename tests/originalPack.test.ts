import { test } from 'node:test';
import assert from 'node:assert/strict';
import {parseOriginalPack, originalItems, originalScope} from '../services/originalPack.ts';
import type {SavedExam} from '../types.ts';

const ids=new Set(['first','second']);
const entry={item_id:'first',note:'A note',originals:[{text:'Text <i> as written',source:'Original',alsoFor:['second']}]};
const file=(...entries:unknown[])=>JSON.stringify({format:'medexam-original-wording',version:1,entries});
test('wording import keeps shared-passage warnings and ignores unrelated project fields',()=>{
  const pack=parseOriginalPack(file({...entry,userId:'ignore',originals:[{...entry.originals[0],answers:{}}]}),ids);
  assert.deepEqual([...pack], [['first',{note:entry.note,originals:entry.originals}]]);
  assert.notEqual(originalScope('a','bc'), originalScope('ab','c'));
  assert.notEqual(originalScope('one','p'),originalScope('two','p'));
  assert.notEqual(originalScope('one','p'),originalScope('one','q'));
});
test('reject wrong projects, duplicate entries, invalid source data and spoofed cross-links',()=>{
  for(const text of ['bad',file(),JSON.stringify({format:'medexam-project'}),file(entry,entry),
    file(entry,{...entry,item_id:'other'}),file({...entry,originals:[null]}),file({...entry,originals:[]}),
    file({...entry,originals:[{...entry.originals[0],alsoFor:['other']}]}),
    file({...entry,originals:[{...entry.originals[0],text:' '.repeat(17000)}]})])
    assert.throws(()=>parseOriginalPack(text,ids),/original wording/);
});
test('eligible source IDs come from current private tagged banks only',()=>{
  const bank={studyPriority:{first:{},second:{}},questions:[
    {personalSource:true,metadata:{itemId:'first'}},{metadata:{itemId:'second'}},
    {personalSource:true,metadata:{itemId:'third'}}]} as unknown as SavedExam;
  assert.deepEqual([...originalItems([bank])],['first']);
  assert.equal(originalItems([{...bank,retired:true}]).size,0);
});
