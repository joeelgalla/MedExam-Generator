import test from 'node:test';
import assert from 'node:assert/strict';
import {projectLock} from '../services/projectLock.ts';
const tick=()=>new Promise(r=>setTimeout(r,10));
class FakeLocks {
  held=false; queue:any[]=[];
  request(_name:string,options:any,callback:any){return new Promise<void>((resolve,reject)=>{if(options.ifAvailable&&this.held){resolve(callback(null));return;}
    const job={options,callback,resolve,reject};options.signal?.addEventListener('abort',()=>{this.queue=this.queue.filter(j=>j!==job);reject(Object.assign(new Error('aborted'),{name:'AbortError'}));});this.queue.push(job);this.next();});}
  next(){if(this.held||!this.queue.length)return;const j=this.queue.shift();if(j.options.signal?.aborted){this.next();return;}this.held=true;Promise.resolve().then(()=>j.callback({})).then(j.resolve,j.reject).finally(()=>{this.held=false;this.next();});}
}
function setup(retryMs=3){const locks=new FakeLocks(),bus=new Set<any>();const clients:any[]=[];
 const client=(beforeRelease=async()=>{},afterAcquire=async()=>{})=>{const listeners=new Set<any>();const channel={postMessage(data:any){for(const c of bus)if(c!==channel)for(const fn of c.listeners)void fn({data});},listeners,addEventListener(_n:string,f:any){listeners.add(f);},removeEventListener(_n:string,f:any){listeners.delete(f);},close(){bus.delete(channel);}};bus.add(channel);const states:string[]=[];const api=projectLock({retryMs,name:'project',locks:locks as any,channel:channel as any,onState:s=>states.push(s),beforeRelease,afterAcquire});clients.push(api);return {api,states};};
 return {locks,bus,client,close:()=>clients.forEach(c=>c.dispose())};
}
test('a blocked tab becomes editable automatically when the owner closes',async()=>{const f=setup();try{const a=f.client();await tick();const b=f.client();await tick();assert.equal(a.states.at(-1),'ready');assert.equal(b.states.at(-1),'waiting');a.api.dispose();await tick();assert.equal(b.states.at(-1),'ready');}finally{f.close();}});
test('the original holder automatically recovers after handing off and the new holder closes',async()=>{const f=setup();try{const a=f.client();await tick();const b=f.client();await tick();b.api.useHere();await tick();assert.equal(b.states.at(-1),'ready');b.api.dispose();await tick();assert.equal(a.states.at(-1),'ready');}finally{f.close();}});
test('Use this tab saves before handoff, then reads the saved answers',async()=>{const f=setup();const order:string[]=[];let answer='';try{const a=f.client(async()=>{await tick();answer='B';order.push('saved');});await tick();const b=f.client(async()=>{},async()=>{assert.equal(answer,'B');order.push('loaded');});await tick();b.api.useHere();await tick();await tick();assert.deepEqual(order,['saved','loaded']);assert.equal(a.states.at(-1),'waiting');assert.equal(b.states.at(-1),'ready');a.api.useHere();await tick();assert.equal(a.states.at(-1),'ready');}finally{f.close();}});
test('a failed save retains ownership and cannot enable two writers',async()=>{const f=setup();try{const a=f.client(async()=>{throw new Error('offline');});await tick();const b=f.client();await tick();b.api.useHere();await tick();assert.equal(a.states.at(-1),'ready');assert.equal(b.states.at(-1),'waiting');}finally{f.close();}});
test('disposing during async acquisition releases the lock for the next tab',async()=>{const f=setup();try{let done!:()=>void;const a=f.client(async()=>{},()=>new Promise<void>(r=>{done=r;}));await tick();const b=f.client();a.api.dispose();done();await tick();assert.equal(b.states.at(-1),'ready');assert.ok(!a.states.includes('ready'));}finally{f.close();}});
test('the new writer can reload without handing the project back to its previous tab',async()=>{
  const f=setup(800);
  try {
    const a=f.client();await tick();
    const b=f.client();await tick();
    assert(!a.states.includes("waiting"));
    assert.equal(f.locks.queue.length,0);
    b.api.useHere();await tick();
    assert.equal(b.states.at(-1),'ready');
    b.api.dispose();await tick();
    const refresh=f.client();await tick();
    assert.equal(refresh.states.at(-1),'ready');
    assert.equal(a.states.at(-1),'waiting');
  } finally {f.close();}
});
test('third tab gets the handoff even when another tab started waiting first',async()=>{
  const f=setup();
  try {
    const a=f.client();await tick();
    const b=f.client(),c=f.client();await tick();
    c.api.useHere();await tick();await tick();
    assert.equal(a.states.at(-1),'waiting');
    assert.equal(b.states.at(-1),'waiting');
    assert.equal(c.states.at(-1),'ready');
  } finally {f.close();}
});
test('a read failure is not reported as contention and does not retain the lock',async()=>{
  const f=setup();
  try {
    const a=f.client(undefined,async()=>{throw new Error('read failed');});await tick();
    assert.equal(a.states.at(-1),'error');
    const b=f.client();await tick();
    assert.equal(b.states.at(-1),'ready');
  } finally {f.close();}
});
test('an already queued older client passes a requested handoff to the intended writer',async()=>{
  const f=setup(5);
  try {
    const a=f.client();await tick();
    let release:(()=>void)|undefined;
    let requests=0;
    // An old client queues immediately and only listens when holding the lock.
    f.bus.add({listeners:[(event:any)=>{
      if(event.data.type==='request-control'){requests++;release?.();}
    }]});
    void f.locks.request('project',{},()=>new Promise<void>(r=>{release=r;}));
    const b=f.client();await tick();
    b.api.useHere();
    await tick();await tick();await tick();
    assert.equal(a.states.at(-1),'waiting');
    assert.equal(b.states.at(-1),'ready');
    assert.equal(requests,2);
  } finally {f.close();}
});
