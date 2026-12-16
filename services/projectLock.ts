/** Only an explicit handoff queues behind the writer. Idle tabs probe without
 * joining the Web Locks queue, so they cannot grab a project during a reload. */
export type LockState = 'opening'|'waiting'|'ready'|'transferring'|'error';

export function projectLock({name,locks,channel,onState,beforeRelease,afterAcquire,
  retryMs=2400, restore=false}:{
  name:string;locks:Pick<LockManager,'request'>;channel:Pick<BroadcastChannel,'postMessage'|'addEventListener'|'removeEventListener'|'close'>;
  onState:(state:LockState,message?:string)=>void;
  beforeRelease:()=>Promise<void>;afterAcquire:()=>Promise<void>;
  retryMs?:number;restore?:boolean;
}) {
  let stopped=false,owned=false,ready=false,transferring=false,waiting=false;
  let pending:AbortController|undefined, release:(()=>void)|undefined;
  let timer:ReturnType<typeof setTimeout>|undefined;
  let reminder:ReturnType<typeof setTimeout>|undefined;
  let error=false;
  const state=(s:LockState,message?:string)=>{if(!stopped)onState(s,message);};
  const schedule=()=>{
    clearTimeout(timer);
    if(!stopped&&!owned&&!pending&&!error) timer=setTimeout(()=>{
      if(typeof document!=='undefined' && document.hidden) schedule();
      else request(false);
    },retryMs);
  };
  const request=(explicit:boolean)=>{
    if(stopped||owned||pending)return;
    clearTimeout(timer);
    const controller=new AbortController();
    pending=controller;
    if(explicit)state('transferring','Waiting for the other tab to save your answers…');
    const opts:LockOptions=explicit?{signal:controller.signal}:{ifAvailable:true};
    void locks.request(name,opts,async lock=>{
      if(stopped||controller.signal.aborted)return;
      if(!lock){
        if(!waiting){waiting=true;state('waiting');}
        return;
      }
      clearTimeout(reminder);
      pending=undefined;owned=true;waiting=false;restore=false;
      state('opening');
      const held=new Promise<void>(resolve=>{release=resolve;});
      try {
        await afterAcquire();
        if(!stopped){ready=true;state('ready');}
        await held;
      } catch(e) {
        error=true;state('error',(e as Error).message);
      } finally {
        ready=false;owned=false;release=undefined;
      }
    }).catch(e=>{
      if(e.name!=='AbortError'){error=true;state('error','Could not open this project for editing. Reload to try again.');}
    }).finally(()=>{
      if(pending===controller)pending=undefined;
      if(!stopped&&!error&&waiting&&restore){restore=false;request(true);}
      else schedule();
    });
    if(explicit){
      // A client running the older build can already be queued. If it inherits
      // the lock instead, ask the new holder to save and release in turn.
      const ask=()=>{
        if(stopped || pending!==controller || controller.signal.aborted)return;
        channel.postMessage({type:'request-control'});
        reminder=setTimeout(ask,Math.min(retryMs,900));
      };
      ask();
    }
  };
  const listener=async(event:MessageEvent)=>{
    if(stopped)return;
    if(event.data?.type==='transfer-failed'&&!owned&&pending){
      restore=false;clearTimeout(reminder);pending.abort();waiting=true;state('waiting',String(event.data.message));return;
    }
    if(event.data?.type!=='request-control'||!owned||transferring)return;
    if(!ready){
      channel.postMessage({type:'transfer-failed',message:'The other tab is loading your answers. Try again in a moment.'});
      return;
    }
    transferring=true;state('transferring','Saving your answers before switching tabs…');
    try{
      await beforeRelease();
      ready=false;waiting=true;release?.();
      state('waiting','Continued in another tab. Use this tab to switch back.');
    } catch(e){
      if(!stopped){
        state('ready');
        channel.postMessage({type:'transfer-failed',message:(e as Error).message||'The other tab could not save yet. Finish saving there, then try again.'});
      }
    } finally{transferring=false;}
  };
  const visible=()=>{if(!document.hidden&&waiting) request(false);};
  if(typeof document!=='undefined')document.addEventListener('visibilitychange',visible);
  channel.addEventListener('message',listener as EventListener);
  state('opening');request(false);
  return {
    useHere(){
      // Don't lose a click which races a passive ifAvailable check.
      if(waiting && pending && !pending.signal.aborted){restore=true;return;}
      request(true);
    },
    isWriter(){return ready&&!transferring;},
    dispose(){
      stopped=true;clearTimeout(timer);clearTimeout(reminder);pending?.abort();release?.();
      if(typeof document!=='undefined')document.removeEventListener('visibilitychange',visible);
      channel.removeEventListener('message',listener as EventListener);channel.close();
    }
  };
}
