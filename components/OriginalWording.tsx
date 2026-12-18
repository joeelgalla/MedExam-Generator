import React, {createContext, useContext, useEffect, useState} from 'react';
import {deviceOriginals, maxOriginalBytes, originalItems, originalScope, parseOriginalPack,
  type OriginalEntry as Entry, type OriginalPack, type OriginalPassage as Source} from '../services/originalPack';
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

type Index = {project:string; items?:Set<string>; loading?:boolean};
const Directory = createContext<Index|null>(null);
const Opened = createContext<Map<string,Entry>|null>(null);

const Pending = createContext<Set<string>>(new Set());
type Local = {pack?:OriginalPack; items:Set<string>; install:(text:string)=>Promise<void>; temporary:boolean};
const Device = createContext<Local|null>(null);

export function AddOriginals({item}:{item?:string}){
  const device=useContext(Device), cloud=useContext(Directory);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const input=React.useRef<HTMLInputElement>(null);
  if(!device?.items.size || (item && !device.items.has(item)))return null;
  if(item && (device.pack?.has(item) || cloud?.items?.has(item)))return null;
  if(!item && ((cloud?.loading && !device.pack) || [...device.items].every(id=>cloud?.items?.has(id))))return null;
  const full=device.pack && [...device.items].every(id=>device.pack!.has(id));
  async function choose(file?:File){
    if(!file || busy)return;
    setError('');setBusy(true);
    try{
      if(file.size>maxOriginalBytes)throw new Error('Choose an original wording file under 4 MB.');
      await device!.install(await file.text());
    }catch(e){setError(e instanceof Error?e.message:'Could not read this file.');}
    finally{setBusy(false);}
  }
  return <div data-private-source="" className="text-sm print:hidden">
    {device.pack && !item && <p className="text-slate-700" role="status">Original wording added for {device.pack.size} questions {device.temporary?'in this tab only. Storage was unavailable.':'on this device.'}</p>}
    {!full && <>
      <input ref={input} className="hidden" type="file" accept=".json,application/json" aria-label="Original wording file"
        onChange={e=>{const file=e.target.files?.[0];e.target.value='';void choose(file);}}/>
      <button className="text-blue-700 font-semibold underline py-2" type="button" disabled={busy}
        onClick={()=>input.current?.click()}>{busy?'Adding…':'Add original wording'}</button>
      <span className="ml-2 text-slate-600">Choose the separate source file. Your answers stay in place.</span>
    </>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
  </div>;
}

// Keep private text out of serialized state, exports, prompts and the DOM
// until a student opens the specific source after answering.
export function OriginalDirectory({project, account, projectId, banks, attempt, children}:{project?:string; account:string; projectId:string; banks?:SavedExam[]; attempt?:ActiveExamState; children:React.ReactNode}) {
  const opened=React.useMemo(()=>new Map<string,Entry>(),[project]);
  const scope=originalScope(account,projectId);
  const items=React.useMemo(()=>originalItems(banks),[banks]);
  const [local,setLocal]=useState<{scope:string;pack:OriginalPack;temporary:boolean}>();
  const loaded=local?.scope===scope?local:undefined;
  const eligible=items.size>0;
  useEffect(()=>{
    if(!eligible)return;
    let stale=false;
    deviceOriginals(scope).then(pack=>{
      if(!stale && pack instanceof Map)setLocal(old=>old?.scope===scope?old:{scope,pack,temporary:false});
    }).catch(()=>{});
    return ()=>{stale=true;};
  },[scope,eligible]);
  async function install(text:string){
    const pack=parseOriginalPack(text,items);
    const next=new Map([...(loaded?.pack||[]),...pack]);
    let temporary=false;
    try{await deviceOriginals(scope,next);}catch{temporary=true;}
    setLocal({scope,pack:next,temporary});
  }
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
  return <Tags.Provider value={tags}><Opened.Provider value={opened}><Directory.Provider value={directory?.project===project ? directory : project ? {project,loading:true} : null}>
    <Device.Provider value={{items,pack:loaded?.pack,install,temporary:!!loaded?.temporary}}>
      <Pending.Provider value={pending}>{children}</Pending.Provider>
    </Device.Provider>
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
  if (!loaded) return <><p role="alert">Original wording unavailable. <button className="underline" onClick={()=>{setLoaded(undefined);setRetry(n=>n+1);}}>Retry</button></p><AddOriginals item={item}/></>;
  return <Passages loaded={loaded}/>;
}

function Passages({loaded}:{loaded:Entry}){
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
  const device=useContext(Device);
  if (!question.personalSource || !id) return null;
  const local=device?.items.has(id) && device.pack?.get(id);
  const cloud=directory && (!directory.items || directory.items.has(id)) ? directory.project : null;
  if(!cloud && !local && !device?.items.has(id))return null;
  return <details data-private-source="" className="mt-3 border border-indigo-100 bg-white rounded-lg p-3 text-sm leading-relaxed break-words print:hidden"
    onToggle={e=>setOpen(e.currentTarget.open)}>
    <summary className="font-semibold text-indigo-800 cursor-pointer">Original wording &amp; sources</summary>
    {open && (local && !directory?.items?.has(id)
      ? <><Passages key={id} loaded={local}/>{device?.temporary && <p role="status">Available in this tab only. Storage was unavailable.</p>}</>
      : cloud ? <EntryText key={cloud+':'+id} project={cloud} item={id}/> : <AddOriginals item={id}/>)}
  </details>;
}
