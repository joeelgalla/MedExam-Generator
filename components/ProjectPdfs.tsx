import React, {lazy, Suspense, useEffect, useState} from 'react';
import type {Project} from '../types';
import {projectPdfLibrary} from '../services/projectPdfLibrary';
import {pagesForItem, type PdfLibrary, type SourcePage} from '../services/pdfReferences';
import {PdfAccess, PdfLoad} from './PdfAccess';

const PdfReader=lazy(()=>import('./PdfReader'));
type Focus={citations:SourcePage[];target?:SourcePage};

export default function ProjectPdfs({project, enabled, reviewing, children}:{
  project:Project;enabled:boolean;reviewing:boolean;children:React.ReactNode;
}){
  const [library,setLibrary]=useState<PdfLibrary|null>(null);
  const [focus,setFocus]=useState<Focus|null>(null);
  const [failed,setFailed]=useState(false);
  const [retry,setRetry]=useState(0);
  const compatible=enabled && project.blueprint.some(b=>b.files.some(f=>/^course-[0-9a-f]{12}$/.test(f.id)));
  const available=compatible && reviewing;
  const id=project.id;
  useEffect(()=>{
    if(!available)setFocus(null);
    if(!compatible)setLibrary(null);
  },[available,compatible]);
  useEffect(()=>{
    if(!compatible || library)return;
    const request=new AbortController();
    setFailed(false);
    projectPdfLibrary(id,request.signal).then(value=>{
      if(!request.signal.aborted)setLibrary(value);
    }).catch(()=>{if(!request.signal.aborted)setFailed(true);});
    return ()=>request.abort();
  },[compatible,id,retry,library]);

  return <PdfLoad.Provider value={available && failed ? ()=>setRetry(n=>n+1) : null}>
    <PdfAccess.Provider value={available && library ? {
      index:library.index,
      open:(q,target,custom)=>{
        const citations=custom || pagesForItem(library.index,q.metadata.itemId);
        if(target || citations.length)setFocus({citations,target});
      }
    }:null}>
      {children}
      {available && library && focus &&
        <Suspense fallback={<p role="status" className="fixed bottom-5 left-5 z-50 bg-white p-3 shadow">Opening reader…</p>}>
          <PdfReader library={library} {...focus} close={()=>setFocus(null)}/>
        </Suspense>}
    </PdfAccess.Provider>
  </PdfLoad.Provider>;
}
