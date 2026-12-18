import React, {createContext, useContext, useEffect, useState} from 'react';
import {pendingItems} from '../services/answerFeedback';
import type {ActiveExamState,ExamQuestion,SavedExam} from '../types';

const Tags=createContext(new Map<string,string[]>());
export function SourceTags({question}:{question:ExamQuestion}) {
  const tags=useContext(Tags).get(question.metadata.itemId || '');
  if (!question.personalSource || !tags?.length) return null;
  return <span aria-label="Source tags" className="inline-flex flex-wrap gap-1 print:hidden">
    {tags.map(label=><span key={label} className="px-2 py-1 rounded-full text-xs font-semibold bg-indigo-100 text-indigo-900">{label}</span>)}
  </span>;
}

type Index = {project:string; items?:Set<string>};
const Directory = createContext<Index|null>(null);
const Opened = createContext<Map<string,Entry>|null>(null);
type Source = {source:string; text:string; alsoFor?:string[]};
const Pending = createContext<Set<string>>(new Set());
type Entry = {originals:Source[]; note:string};

// Keep private text out of serialized state, exports, prompts and the DOM
// until a student opens the specific source after answering.
export function OriginalDirectory({project, banks, attempt, children}:{project?:string; banks?:SavedExam[]; attempt?:ActiveExamState; children:React.ReactNode}) {
  const opened=React.useMemo(()=>new Map<string,Entry>(),[project,banks]);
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
  const pending=React.useMemo(()=>pendingItems(attempt),[attempt]);
  const tags=React.useMemo(()=>new Map((banks||[]).filter(b=>!b.retired)
    .flatMap(b=>Object.entries(b.studyPriority||{}).map(([id,entry])=>[id,entry.tags] as const))),[banks]);
  return <Tags.Provider value={tags}><Opened.Provider value={opened}><Directory.Provider value={directory?.project===project ? directory : project ? {project} : null}>
    <Pending.Provider value={pending}>{children}</Pending.Provider>
  </Directory.Provider></Opened.Provider></Tags.Provider>;
}

function EntryText({project,item}:{project:string; item:string}) {
  const opened=useContext(Opened);
  const [loaded,setLoaded]=useState<Entry|null>(()=>opened?.get(item));
  const [retry,setRetry]=useState(0);
  useEffect(()=>{
    const found=opened?.get(item);
    if(found){setLoaded(found);return;}
    const cancel=new AbortController();
    async function load() {
      const {supabase}=await import('../lib/supabase');
      const {data,error}=await supabase.from('review_originals').select('originals,note')
        .eq('project_id',project).eq('item_id',item).abortSignal(cancel.signal).maybeSingle();
      if (cancel.signal.aborted) return;
      if (error || !data || !Array.isArray(data.originals) ||
        data.originals.some((s:Source)=>typeof s?.text!=='string'||typeof s.source!=='string')) setLoaded(null);
      else {opened?.set(item,data);setLoaded(data);}
    }
    load().catch(()=>{if(!cancel.signal.aborted)setLoaded(null);});
    return ()=>cancel.abort();
  },[project,item,retry,opened]);
  if (loaded===undefined) return <p role="status">Loading original wording…</p>;
  if (!loaded) return <p role="alert">Original wording unavailable. <button className="underline" onClick={()=>{setLoaded(undefined);setRetry(n=>n+1);}}>Retry</button></p>;
  return <div className="mt-2 space-y-3">
    <p className="text-slate-600">These are the original notes. They can contain mistakes or older answers. {loaded.note}</p>
    {loaded.originals.map((entry,i)=><Passage key={i} entry={entry}/>)}
  </div>;
}

function Passage({entry}:{entry:Source}) {
  const pending=useContext(Pending);
  const [shown,setShown]=useState(false);
  if (!shown && Array.isArray(entry.alsoFor) && entry.alsoFor.some(id=>pending.has(id))) {
    return <button type="button" onClick={()=>setShown(true)}
      className="text-left text-amber-900 bg-amber-50 rounded-md px-3 py-2">
      This passage may reveal a later answer. <span className="font-semibold underline">Show anyway</span>
    </button>;
  }
  return <div className="border-l-2 border-indigo-300 pl-3">
    <p className="font-semibold text-indigo-900">{entry.source}</p>
    <p className="mt-1 whitespace-pre-wrap text-slate-800">{entry.text}</p>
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
