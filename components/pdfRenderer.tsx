import React, {useEffect, useRef, useState} from 'react';
import {getDocument, GlobalWorkerOptions, TextLayer, type PDFDocumentProxy} from 'pdfjs-dist/legacy/build/pdf.mjs';
import worker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url';
import type {Passage} from '../services/pdfReferences';
export {locateQuotes} from './pdfQuotes';
export {getDocument};
GlobalWorkerOptions.workerSrc=worker;

export function Sheet({pdf,num,top,width,height,marks,active,selected}:{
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
