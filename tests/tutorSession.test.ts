import {test, beforeEach, afterEach} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';
import {fixture} from './fixtures.ts';
import type {ExamAttempt, ExamQuestion} from '../types.ts';
import {clearTutorSessions, rememberVisibleTutor, takeVisibleTutor, tutorKey, tutorSession, TutorSession} from '../services/tutorSession.ts';

const questions = fixture().questions as ExamQuestion[];
const scope = {userId:'student',projectId:'demo',attemptId:'attempt'};
const key=tutorKey(scope,questions[1]);
const storage=new Map<string,string>();
const nextTick=()=>new Promise(resolve=>setImmediate(resolve));

beforeEach(()=>{
  storage.clear();
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{
    getItem:(k:string)=>storage.get(k)??null, setItem:(k:string,v:string)=>storage.set(k,v),
    removeItem:(k:string)=>storage.delete(k),key:(n:number)=>[...storage.keys()][n],
    get length(){return storage.size;},
  }});
});
afterEach(()=>{clearTutorSessions();Reflect.deleteProperty(globalThis,'sessionStorage');});

test('draft and pending question are saved before transport, interrupted sends only restore for manual retry',async()=>{
  const chat=tutorSession(key);
  chat.toggle(true);
  chat.edit('How do I count?');
  assert.equal(new TutorSession(key).snapshot().draft,'How do I count?');
  let calls=0;
  chat.send('How do I count?',async()=>{
    calls++;
    assert.equal(new TutorSession(key).snapshot().pending?.text,'How do I count?');
    return new Promise(()=>{});
  });
  chat.send('Duplicate',async()=>{calls++;return {text:'wrong'};});
  const restored=new TutorSession(key);
  restored.resume();
  restored.resume();
  await nextTick();
  assert.equal(calls,1);
  assert.equal(restored.snapshot().draft,'How do I count?');
  assert.match(restored.snapshot().error!,/Nothing was resent/);
  assert.deepEqual(restored.snapshot().messages,[]);
});

test('completion preserves a new draft, model and turn order across refresh, without saving request context',async()=>{
  const chat=tutorSession(key);
  chat.send('Add?',async()=>({text:'Sum',model:'gemini-4-neon',modelVersion:'gemini-4-neon-001',analysis:'not chat history'}));
  chat.edit('What next?');
  await nextTick();
  const restored=new TutorSession(key).snapshot();
  assert.equal(restored.open,true);
  assert.equal(restored.draft,'What next?');
  assert.deepEqual(restored.messages,[{role:'user',text:'Add?'},{role:'assistant',text:'Sum',model:'gemini-4-neon',modelVersion:'gemini-4-neon-001'}]);
  assert.equal(restored.pending,undefined);
  for(const other of [tutorKey(scope,questions[0]),tutorKey(scope,questions[1],'retake'),
    tutorKey({...scope,userId:'another'},questions[1]),tutorKey({...scope,projectId:'other'},questions[1])]){
    assert.equal(new TutorSession(other).snapshot().draft,'');
  }
  const history=[{id:'attempt',questions}] as ExamAttempt[];
  rememberVisibleTutor(key);
  assert.deepEqual(takeVisibleTutor('student','demo',history),{attemptId:'attempt',number:2,questionId:2});
  assert.equal(takeVisibleTutor('student','demo',history),undefined);
  rememberVisibleTutor(key);
  assert.equal(takeVisibleTutor('another','demo',history),undefined);
});

test('stop, clear and sign out invalidate late answers and leave unrelated tab data alone',async()=>{
  const chat=tutorSession(key);
  storage.set('unrelated','keep');
  chat.send('First',async()=>({text:'late'}));
  chat.edit('Second');
  chat.stop();
  await nextTick();
  assert.equal(chat.snapshot().draft,'Second');
  assert.equal(chat.snapshot().failed,'First');
  assert.equal(chat.snapshot().messages.length,0);
  chat.send('First',async()=>({text:'late again'}));
  chat.clear();
  await nextTick();
  assert.equal(storage.has(key),false);
  chat.send('Next',async()=>({text:'late after logout'}));
  rememberVisibleTutor(key);
  clearTutorSessions();
  await nextTick();
  assert.deepEqual([...storage],[['unrelated','keep']]);
});

test('unavailable storage is reported and cannot prevent sending or editing',async()=>{
  sessionStorage.setItem=()=>{throw new Error('Quota exceeded');};
  const chat=tutorSession(key);
  chat.send('Help',async()=>{throw new Error('Offline');});
  await nextTick();
  assert.equal(chat.snapshot().unsaved,true);
  assert.equal(chat.snapshot().draft,'Help');
  assert.equal(chat.snapshot().messages.length,0);
});

test('the tab can rejoin a pending reply without issuing a second POST, including when no reply exists',async()=>{
  let calls=0;
  type Event = {origin:string; data:object; ports:[{postMessage:(reply:unknown)=>void}]; waitUntil:(work:Promise<unknown>)=>void};
  let dispatch!:(e:Event)=>void;
  const self={location:{origin:'https://test.invalid'},addEventListener:(name:string,fn:typeof dispatch)=>{
    assert.equal(name,'message');dispatch=fn;
  }};
  const fetch=async(path:string, init:RequestInit)=>{
    assert.equal(path,'/api/chat');
    assert.equal(init.method,'POST');
    calls++;
    return new Response('done');
  };
  vm.runInNewContext(readFileSync('public/tutor/replies.js','utf8'),{self,fetch,AbortController,setTimeout:()=>0,clearTimeout:()=>{}});
  const id=crypto.randomUUID();
  const send=(action:string)=>new Promise<any>(resolve=>dispatch({
    origin:self.location.origin,data:{id,action,authorization:'synthetic',body:'{}'},
    ports:[{postMessage:resolve}],waitUntil:work=>void work,
  }));
  assert.equal((await send('resume')).missing,true);
  assert.equal(calls,0);
  const results=await Promise.all([send('send'),send('resume'),send('send')]);
  assert.deepEqual(results.map(x=>x.text),['done','done','done']);
  void send('forget');
  assert.equal((await send('resume')).missing,true);
  assert.equal(calls,1);
});
