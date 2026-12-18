import React, {createContext, useContext, useEffect, useState} from 'react';
import type {ExamQuestion} from '../types';

type Index = {project:string; items?:Set<string>};
const Directory = createContext<Index|null>(null);
type Source = {source:string; text:string};
type Entry = {originals:Source[]; note:string};

// Keep private text out of serialized state, exports, prompts and the DOM
// until a student opens the specific source after answering.
export function OriginalDirectory({project, children}:{project?:string; children:React.ReactNode}) {
  const [directory,setDirectory]=useState<Index|null>(null);
  useEffect(()=>{
    if (!project) {setDirectory(null);return;}
    const cancel=new AbortController();
    async function load() {
      const {supabase}=await import('../lib/supabase');
      const {data,error}=await supabase.from('review_originals').select('item_id')
        .eq('project_id',project).abortSignal(cancel.signal);
      if (!cancel.signal.aborted) setDirectory({project,items:error ? undefined :
        new Set((data||[]).map(item=>item.item_id))});
    }
    load().catch(()=>{if(!cancel.signal.aborted)setDirectory({project});});
    return ()=>cancel.abort();
  },[project]);
  return <Directory.Provider value={directory?.project===project ? directory : null}>{children}</Directory.Provider>;
}

function EntryText({project,item}:{project:string; item:string}) {
  const [loaded,setLoaded]=useState<Entry|null>();
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    const cancel=new AbortController();
    async function load() {
      const {supabase}=await import('../lib/supabase');
      const {data,error}=await supabase.from('review_originals').select('originals,note')
        .eq('project_id',project).eq('item_id',item).abortSignal(cancel.signal).maybeSingle();
      if (cancel.signal.aborted) return;
      if (error || !data || !Array.isArray(data.originals) ||
        data.originals.some((s:Source)=>typeof s?.text!=='string'||typeof s.source!=='string')) setLoaded(null);
      else setLoaded(data);
    }
    load().catch(()=>{if(!cancel.signal.aborted)setLoaded(null);});
    return ()=>cancel.abort();
  },[project,item,retry]);
  if (loaded===undefined) return <p role="status">Loading original wording…</p>;
  if (!loaded) return <p role="alert">Original wording unavailable. <button className="underline" onClick={()=>{setLoaded(undefined);setRetry(n=>n+1);}}>Retry</button></p>;
  return <div className="mt-2 space-y-3">
    <p className="text-slate-600">These are the original notes. They can contain mistakes or older answers. {loaded.note}</p>
    {loaded.originals.map((entry,i)=><div key={i} className="border-l-2 border-indigo-300 pl-3">
      <p className="font-semibold text-indigo-900">{entry.source}</p>
      <p className="mt-1 whitespace-pre-wrap text-slate-800">{entry.text}</p>
    </div>)}
  </div>;
}

export function OriginalWording({question}:{question:ExamQuestion}) {
  const directory=useContext(Directory);
  const [open,setOpen]=useState(false);
  const id=question.metadata.itemId;
  if (!directory || !question.personalSource || !id || (directory.items && !directory.items.has(id))) return null;
  return <details data-private-source="" className="mt-3 border border-indigo-100 bg-white rounded-lg p-3 text-sm leading-relaxed break-words print:hidden"
    onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary className="font-semibold text-indigo-800 cursor-pointer">Original wording &amp; sources</summary>
    {open&&<EntryText key={directory.project+':'+id} project={directory.project} item={id}/>}
  </details>;
}
