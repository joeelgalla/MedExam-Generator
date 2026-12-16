import React, {useEffect, useLayoutEffect, useMemo, useRef, useState} from 'react';
import {createPortal} from 'react-dom';
import {ChevronDown, ChevronUp, Highlighter, Minus, Plus, RotateCcw, X} from 'lucide-react';
import {getDocument, GlobalWorkerOptions, TextLayer, type PDFDocumentProxy} from 'pdfjs-dist/legacy/build/pdf.mjs';
import worker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import {pageAt, pageLabel, pageLayout, passageStep, passagesFor, wrapPassage,
  type PdfLibrary, type SourcePage, type Passage} from '../services/pdfReferences';
import './PdfReader.css';
import {locateQuotes} from './pdfQuotes';

GlobalWorkerOptions.workerSrc=worker;

type Props = {library:PdfLibrary; citations:SourcePage[]; target?:SourcePage; close:()=>void};
type Position = {doc:number;page:number;hit:number};

function Sheet({pdf,num,top,width,height,marks,active,selected}:{
  pdf:PDFDocumentProxy;num:number;top:number;width:number;height:number;
  marks:Passage[];active?:Passage;selected:boolean;
}) {
  const canvas=useRef<HTMLCanvasElement>(null);
  const layer=useRef<HTMLDivElement>(null);
  const [failure,setFailure]=useState(false);
  useEffect(()=>{
    const surface=canvas.current!, container=layer.current!;
    let stopped=false, drawing:ReturnType<Awaited<ReturnType<typeof pdf.getPage>>['render']>|undefined;
    let text:TextLayer|undefined;
    setFailure(false);
    async function paint(){
      const page=await pdf.getPage(num);
      if(stopped)return;
      const scale=width/page.getViewport({scale:1}).width;
      const viewport=page.getViewport({scale});
      const density=Math.min(window.devicePixelRatio || 1, 2.5, Math.sqrt(6000000/(width*height)));
      surface.width=Math.round(width*density);
      surface.height=Math.round(height*density);
      drawing=page.render({canvas:surface,viewport,transform:[density,0,0,density,0,0]});
      await drawing.promise;
      if(stopped)return;
      // Transparent, selectable text over the original page, independent of our highlights.
      container.style.setProperty('--total-scale-factor',String(scale*page.userUnit));
      text=new TextLayer({textContentSource:page.streamTextContent(),viewport,container});
      await text.render().catch(()=>{}); // A scan can be readable without a text layer.
    }
    paint().catch(()=>{if(!stopped)setFailure(true);});
    return ()=>{
      stopped=true;
      drawing?.cancel();
      text?.cancel();
      container.replaceChildren();
      surface.width=surface.height=0;
    };
  },[pdf,num,width,height]);
  return <div className="reader-page" role="region" aria-label={`PDF page ${num}`} style={{top,width,height}}>
    <canvas ref={canvas} aria-hidden="true" />
    <div ref={layer} className="reader-text" />
    {marks.map((m,k)=>m.boxes.map(([x,y,w,h],j)=>
      <span aria-hidden="true" key={k+'-'+j} className={m===active && selected?'reader-hit is-current':'reader-hit'}
        style={{left:(100*x)+'%',top:(100*y)+'%',width:(100*w)+'%',height:(100*h)+'%'}}/>))}
    {failure&&<p role="alert">Could not render this page. Reopen the document to retry.</p>}
  </div>;
}

export default function PdfReader({library,citations:original,target,close}:Props){
  const [citations,setCitations]=useState(original);
  const quoteMode=!!original[0]?.quotes;
  const marks=useMemo(()=>passagesFor(citations),[citations]);
  const docs=library.index.documents;
  const initial=target || marks[0] || citations[0];
  const [position,setPosition]=useState<Position>(()=>({doc:initial.doc,page:initial.page,
    hit:marks.findIndex(m=>m.doc===initial.doc && m.page===initial.page)}));
  const [highlight,setHighlight]=useState(true);
  const [zoom,setZoom]=useState(1);
  const [retry,setRetry]=useState(0);
  const [loaded,setLoaded]=useState<{pdf:PDFDocumentProxy;doc:number}|null>(null);
  const [error,setError]=useState('');
  const [progress,setProgress]=useState(0);
  const [box,setBox]=useState({width:0,height:0});
  const [scroll,setScroll]=useState(0);
  const [pageInput,setPageInput]=useState<string|null>(null);
  const dialog=useRef<HTMLDialogElement>(null);
  const area=useRef<HTMLDivElement>(null);
  const prior=useRef<{position:Position;top:number;x:number;y:number} | null>(null);
  const doc=docs[position.doc];
  const active=marks[position.hit];
  const pdf=loaded?.doc===position.doc?loaded.pdf:null;
  const width=Math.max(1,Math.round(Math.min(820,box.width-(box.width<580?16:54))*zoom));
  const layout=useMemo(()=>pageLayout(doc,width),[doc,width]);
  const page=pageAt(layout.pages,scroll+box.height*.37);
  const first=Math.max(1,pageAt(layout.pages,scroll)-1);
  const end=Math.min(layout.pages.length,pageAt(layout.pages,scroll+box.height)+1);
  const options=useMemo(()=>[...new Set([...citations.map(c=>c.doc),initial.doc,...docs.map((_,i)=>i)])],[citations,docs,initial.doc]);
  const cited=useMemo(()=>citations.filter(c=>c.doc===position.doc).sort((a,b)=>a.page-b.page),[citations,position.doc]);
  const marked = cited.filter(c=>c.marks.length>0);
  const unmarked = cited.filter(c=>!c.marks.length);
  function pageLinks(group:SourcePage[], label:string) {
    if(!group.length)return null;
    return <div className="reader-page-group" role="group" aria-label={label}>
      <span>{label}</span>
      {group.map(c=>{
        const number=pageLabel(doc,c.page);
        const count=c.marks.length;
        const description=highlight ? (count ? count+(count===1?' passage':' passages') : 'no marked passage') : '';
        return <button type="button" key={c.page} aria-current={page===c.page?'page':undefined}
          aria-label={['Page '+number,description].filter(Boolean).join(', ')}
          title={description||undefined} onClick={()=>goTo(c.doc,c.page)}>
          {number}{highlight && count>0 && <span className="reader-page-count" aria-hidden="true">{count}</span>}
        </button>;
      })}
    </div>;
  }

  useLayoutEffect(()=>{
    const modal=dialog.current!,container=area.current!;
    const prev=document.activeElement;
    modal.showModal();
    container.focus({preventScroll:true});
    const size=()=>{
      const width=container.clientWidth,height=container.clientHeight;
      setBox(prev=>prev.width===width && prev.height===height?prev:{width,height});
    };
    size();
    const observer=new ResizeObserver(size);
    observer.observe(container);
    const overflow=document.body.style.overflow;
    document.body.style.overflow='hidden';
    return ()=>{
      observer.disconnect();
      document.body.style.overflow=overflow;
      modal.close();
      if(prev instanceof HTMLElement && prev.isConnected)prev.focus({preventScroll:true});
    };
  },[]);

  useEffect(()=>{
    let disposed=false,job:ReturnType<typeof getDocument>|undefined;
    const controller=new AbortController();
    setError('');setLoaded(null);setProgress(0);
    async function load(){
      const bytes=await library.load(doc,controller.signal,n=>{if(!disposed)setProgress(n);});
      if(disposed)return;
      // PDF.js transfers the buffer to its worker. Never detach a shared cached copy.
      job=getDocument({data:bytes.slice(),useSystemFonts:true,useWasm:false});
      const pdf=await job.promise;
      if(disposed)return;
      if(pdf.numPages!==doc.sizes.length)throw new Error('This PDF is a different edition.');
      // Each quote group is scoped to one document. If PDF text extraction
      // differs from the uploaded excerpt, leave the page readable and unmarked.
      if(quoteMode && position.doc===original[0].doc){
        const matched=await Promise.all(original.map(s=>locateQuotes(pdf,s,controller.signal).catch(()=>s)));
        if(disposed)return;
        const first=matched.find(s=>s.marks.length);
        setCitations(matched);
        if(first)setPosition(pos=>pos.hit>=0?pos:{doc:first.doc,page:first.page,hit:0});
      }
      setLoaded({pdf,doc:position.doc});
    }
    load().catch(()=>{if(!disposed)setError('This PDF could not be opened. Check your connection and try again.');});
    return ()=>{disposed=true;controller.abort();void job?.destroy().catch(()=>{});};
  },[library,doc,position.doc,retry,original,quoteMode]);

  // Capture as we scroll. By effect cleanup, a zoom-out may already have
  // shortened the document and clamped scrollTop to the new last page.
  function remember(el:HTMLDivElement){
    const center=el.scrollTop+box.height/2;
    const n=pageAt(layout.pages,center), at=layout.pages[n-1];
    prior.current={position,top:n,y:(center-at.top)/at.height,x:(el.scrollLeft+box.width/2)/el.scrollWidth};
    setScroll(el.scrollTop);
  }
  // The page positions exist before PDF.js loads. A jump can go straight to page
  // 300 without rendering 299 canvases, even over a slow connection.
  useLayoutEffect(()=>{
    const el=area.current;
    if(!el || !box.width)return;
    const p=layout.pages[position.page-1];
    const hit=marks[position.hit];
    const saved=prior.current;
    prior.current=null;
    if(saved && saved.position===position){
      const newPage=layout.pages[saved.top-1];
      el.scrollTop=newPage.top+saved.y*newPage.height-box.height/2;
      el.scrollLeft=saved.x*el.scrollWidth-box.width/2;
    }else if(hit && hit.doc===position.doc && hit.page===position.page){
      const y=Math.min(...hit.boxes.map(b=>b[1]));
      const bottom=Math.max(...hit.boxes.map(b=>b[1]+b[3]));
      const left=Math.min(...hit.boxes.map(b=>b[0]));
      const right=Math.max(...hit.boxes.map(b=>b[0]+b[2]));
      el.scrollTop=p.top+y*p.height-Math.max(22,(box.height-(bottom-y)*p.height)*.43);
      el.scrollLeft=Math.max(0,(left+right)*width/2-box.width/2);
    }else{
      el.scrollTop=p.top-12;
      el.scrollLeft=(el.scrollWidth-box.width)/2;
    }
    remember(el);
    setPageInput(null);
  },[layout,position,box,marks,width]);

  function jump(docIndex:number,n:number,hit=-1){
    if(!docs[docIndex]?.sizes[n-1])return;
    setPosition({doc:docIndex,page:n,hit});
    area.current?.focus({preventScroll:true});
  }
  function step(direction:number){
    if(!highlight || !marks.length)return;
    const hit=wrapPassage(position.hit,direction,marks.length);
    const next=marks[hit];
    jump(next.doc,next.page,hit);
  }
  function goTo(docIndex:number,n:number){
    jump(docIndex,n,highlight?marks.findIndex(m=>m.doc===docIndex&&m.page===n):-1);
  }
  function commitPage(){
    const entered=Number(pageInput);
    setPageInput(null);
    if(Number.isInteger(entered) && entered>0 && entered<=doc.sizes.length)jump(position.doc,entered);
  }
  const canStep=highlight && marks.length>0;
  return createPortal(<dialog className="pdf-reader" ref={dialog} aria-label="PDF reader"
    onCancel={e=>{e.preventDefault();close();}} onClick={e=>{if(e.target===e.currentTarget)close();}}
    onKeyDown={e=>{
      if(e.altKey || e.ctrlKey || e.metaKey)return;
      const dir=passageStep(e.key,canStep,(e.target as HTMLElement).tagName,e.shiftKey);
      if(dir){e.preventDefault();step(dir);}
    }}>
    <div className="reader-window">
      <header className="reader-top">
        <div className="reader-title">
          <select aria-label="Document" value={position.doc} title={doc.title}
            onChange={event=>{
              const ix=Number(event.currentTarget.value);
              goTo(ix,citations.find(p=>p.doc===ix)?.page||1);
            }}>
            {options.map(ix=><option key={ix} value={ix}>{docs[ix].title}</option>)}
          </select>
        </div>
        <div className="reader-zoom">
          <button type="button" aria-label="Zoom out" disabled={zoom<=.6} onClick={()=>setZoom(z=>Math.max(.6,z-.2))}><Minus/></button>
          <button type="button" aria-label="Fit width" title="Fit width" onClick={()=>setZoom(1)}>{zoom===1?'Fit':Math.round(zoom*100)+'%'}</button>
          <button type="button" aria-label="Zoom in" disabled={zoom>=3} onClick={()=>setZoom(z=>Math.min(3,z+.2))}><Plus/></button>
        </div>
        <button className="reader-close" type="button" aria-label="Close PDF" title="Close (Esc)" onClick={close}><X/></button>
      </header>
      <div className="reader-tools">
        <div className="reader-page-nav">
          <label>PDF <input inputMode="numeric" aria-label="PDF page number" value={pageInput??page} onFocus={e=>e.target.select()}
            onChange={e=>setPageInput(e.currentTarget.value)} onBlur={()=>setPageInput(null)}
            onKeyDown={e=>{if(e.key==='Enter'){e.preventDefault();commitPage();}}}/></label>
          <span>/ {doc.sizes.length}</span>
          {doc.offset>0 && page>doc.offset && <span className="reader-printed">p. {pageLabel(doc,page)}</span>}
        </div>
        <div className="reader-find">
          <button type="button" role="switch" aria-checked={highlight} aria-label="Highlights"
            onClick={()=>{
              setHighlight(!highlight);
              if(!highlight && marks.length){
                const i=active && active.doc===position.doc && active.page===page ? position.hit :
                  marks.findIndex(m=>m.doc===position.doc && m.page>=page);
                const next=i>=0?i:Math.max(0,position.hit);
                jump(marks[next].doc,marks[next].page,next);
              }else area.current?.focus({preventScroll:true});
            }}><Highlighter/><span>Highlights</span><i/></button>
          {highlight && <>
            <span role="status" className="reader-count" title="Current passage / total passages">{marks.length ? (position.hit<0?'–':position.hit+1)+' / '+marks.length:'No matches'}</span>
            <button type="button" aria-label="Previous passage" title="Previous passage (↑ or Shift+Enter)" disabled={!canStep} onClick={()=>step(-1)}><ChevronUp/></button>
            <button type="button" aria-label="Next passage" title="Next passage (↓ or Enter)" disabled={!canStep} onClick={()=>step(1)}><ChevronDown/></button>
          </>}
        </div>
      </div>
      <div className="reader-scroll" ref={area} tabIndex={0} role="region" aria-label="PDF pages"
         onScroll={e=>remember(e.currentTarget)}>
        {error ? <div className="reader-message" role="alert">{error}<button type="button" onClick={()=>setRetry(v=>v+1)}><RotateCcw/>Retry</button></div>
          : !pdf ? <div className="reader-message" role="status">Opening {doc.title}…
            <progress className="block mt-3 w-full" aria-label="Opening PDF" value={progress} max={doc.bytes}/></div> : null}
        <div style={{height:layout.height,width:width+16,minWidth:'100%',position:'relative',margin:'auto'}}>
          {pdf && box.width>0 && layout.pages.slice(first-1,end).map((p,i)=>{
            const n=i+first;
            return <Sheet key={n} pdf={pdf} num={n} width={width} top={p.top} height={p.height}
              marks={highlight ? marks.filter(m=>m.page===n && m.doc===position.doc):[]} active={active} selected={highlight}/>;
          })}
        </div>
      </div>
      <footer className="reader-footer">
        {!cited.length && <span>Browsing</span>}
        {highlight ? <>
          {pageLinks(marked,'Highlighted pages')}
          {pageLinks(unmarked,quoteMode?'Unmatched text':'Reference only')}
        </> : pageLinks(cited,quoteMode?'Quoted pages':'Cited pages')}
        {highlight && pdf && !marks.some(m=>m.doc===position.doc&&m.page===page) &&
          <span className="text-xs text-slate-600">{quoteMode?'No exact text match on this page':'No highlight on this page'}</span>}
        <span className="reader-help">{canStep?'↑ ↓  Move between passages':'Scroll to read'}　 Esc  Close</span>
      </footer>
    </div>
  </dialog>,document.body);
}
