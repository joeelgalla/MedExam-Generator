import React, {useContext, useEffect, useRef, useState} from 'react';
import {ReviewAccess} from './ReviewAccess';

import type {PracticeFigures} from '../types';

export const PortableFigures=React.createContext<PracticeFigures|undefined>(undefined);

export function QuestionFigure({hash,label='Case figure'}:{hash:string;label?:string}) {
  const embedded=useContext(PortableFigures)?.[hash];
  const project=useContext(ReviewAccess)?.tutorScope?.projectId;
  const [fetched,setFetched]=useState<{key:string;image?:string}>();
  const [retry,setRetry]=useState(0);
  const dialog=useRef<HTMLDialogElement>(null);
  const key=JSON.stringify([project,hash,retry]);
  const image=fetched?.key===key?fetched.image:undefined;
  useEffect(()=>{
    if(!project && !embedded)return;
    let current=true;
    const request=new AbortController();
    async function load(){
      try {
        let data=embedded;
        if (!data && project) {
          const {supabase} = await import('../lib/supabase');
          if (!current) return;
          const result=await supabase.from('question_figures').select('mime,payload')
            .eq('project_id',project).eq('sha256',hash).abortSignal(request.signal).maybeSingle();
          if (result.error || !result.data) throw Error();
          data=result.data;
        }
        if(!data || !['image/png','image/jpeg'].includes(data.mime)) throw Error();
        const digest=await crypto.subtle.digest('SHA-256',Uint8Array.from(atob(data.payload),c=>c.charCodeAt(0)));
        if([...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('')!==hash) throw Error();
        if(current)setFetched({key,image:'data:'+data.mime+';base64,'+data.payload});
      } catch { if(current)setFetched({key}); }
    }
    void load();
    return ()=>{current=false;request.abort();};
  },[project,hash,key,embedded]);
  if(!project && !embedded)return <p>Open the original project to view this figure.</p>;
  if(!image)return <div className="p-3 mb-4 bg-slate-50 rounded-lg text-sm" role="status">
    {fetched?.key===key ? <>Figure unavailable. <button type="button" onClick={()=>setRetry(v=>v+1)} className="underline">Retry</button></> : 'Loading figure…'}
  </div>;
  return <figure className="my-4">
    <button type="button" className="block max-w-full text-left text-sm text-blue-800" onClick={()=>dialog.current?.showModal()}>
      <img src={image} alt={label} className="block max-w-full max-h-[55vh] object-contain rounded-lg mb-1"/>
      <span className="print:hidden">Enlarge figure</span>
    </button>
    <dialog ref={dialog} aria-label="Enlarged case figure" className="m-auto w-[96vw] max-w-5xl bg-white rounded-xl p-3 backdrop:bg-slate-950/70">
      <form method="dialog" className="flex justify-end mb-2"><button className="action-secondary">Close figure</button></form>
      <div className="overflow-auto max-h-[78vh]"><img className="w-full min-w-[980px] max-w-none" src={image} alt="Enlarged case figure"/></div>
    </dialog>
  </figure>;
}
