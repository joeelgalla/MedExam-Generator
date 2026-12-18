import React, {createContext, useContext} from 'react';
import type {ExamQuestion, TutorReply} from '../types';
import {BookOpen} from 'lucide-react';
import {pageForFile, pageLabel, pagesForItem, passagesFor, type ReaderIndex, type SourcePage} from '../services/pdfReferences';

export type ReaderAccess = {
  index: ReaderIndex;
  open: (question:ExamQuestion, target?:SourcePage, custom?:SourcePage[])=>void;
};
export const PdfAccess=createContext<ReaderAccess|null>(null);
export const PdfLoad=createContext<{failed:boolean;retry:()=>void}|null>(null);
export function PdfStatus(){
  const load=useContext(PdfLoad);
  if(!load)return null;
  return load.failed ? <p className="my-2 text-amber-900" role="alert">The PDF list is unavailable. <button className="underline" type="button" onClick={load.retry}>Retry PDFs</button></p>
    : <p className="my-2 text-slate-600" role="status">Loading course PDFs…</p>;
}

// The analysis comes from a subset of the project's files, which can include
// different pages from the original citations. Only link resolved source IDs.
export function MatchedPdf({question,evidence}:{question:ExamQuestion;evidence:TutorReply['evidence']}){
  const reader=useContext(PdfAccess);
  if(!reader || !evidence?.length)return null;
  const groups=new Map<number,SourcePage[]>();
  for(const {fileId,quote} of evidence){
    const ref=pageForFile(reader.index,fileId);
    if(!ref)continue;
    const pages=groups.get(ref.doc)??[];
    const same=pages.find(p=>p.page===ref.page);
    if(same)same.quotes?.push(quote);
    else pages.push({...ref,quotes:[quote]});
    groups.set(ref.doc,pages);
  }
  return <>{Array.from(groups,([i,pages])=>{
    pages.sort((a,b)=>a.page-b.page);
    const doc=reader.index.documents[i];
    return <button key={i} type="button" className="mb-3 mr-2 rounded-lg bg-white border border-blue-200 px-3 py-2 text-sm text-left font-semibold text-blue-800 hover:bg-blue-50 print:hidden"
      onClick={()=>reader.open(question,pages[0],pages)}>
      View matches in PDF · {groups.size>1 ? doc.title+' · ':''}{pages.map(p=>pageLabel(doc,p.page)).join(', ')}
    </button>;
  })}</>;
}

export function OpenPdf({question, fileId, citation}:{question:ExamQuestion;fileId?:string;citation?:number}){
  const reader=useContext(PdfAccess);
  if(!reader)return null;
  const pages=pagesForItem(reader.index,question.metadata.itemId);
  const single=fileId!==undefined || citation!==undefined;
  const target=fileId!==undefined ? pageForFile(reader.index,fileId)
    : citation!==undefined ? pages.find(p=>p.citation===citation) : passagesFor(pages)[0] || pages[0];
  if(!target)return single ? null : <div className="basis-full text-sm text-slate-600">
    <button type="button" className="inline-flex items-center gap-2 mr-2 rounded-lg border border-blue-200 px-3 py-2 font-semibold text-blue-800 hover:bg-blue-50"
      onClick={()=>reader.open(question)}><BookOpen className="w-4 h-4"/>Browse course PDFs</button>
    No PDF page is linked to this question.
  </div>;
  const doc=reader.index.documents[target.doc];
  if(single)return <button type="button" className="text-blue-700 font-medium hover:underline print:hidden"
    onClick={()=>reader.open(question,{doc:target.doc,page:target.page,marks:[]})}>Open PDF · p. {pageLabel(doc,target.page)}</button>;
  const nums=[...new Set(pages.filter(p=>p.doc===target.doc).map(p=>p.page))].sort((a,b)=>a-b);
  const labels=nums.map(n=>pageLabel(doc,n));
  const range=nums.length>1 && nums[nums.length-1]-nums[0]===nums.length-1
    ? labels[0]+'–'+labels.at(-1) : labels.join(', ');
  return <button type="button" title={doc.title} onClick={()=>reader.open(question)}
    className="inline-flex items-center gap-2 text-sm font-semibold px-3 py-2 text-white bg-blue-700 hover:bg-blue-800 rounded-lg print:hidden">
    <BookOpen className="w-4 h-4"/>Open PDF · {nums.length>1?'pp.':'p.'} {range}
  </button>;
}
