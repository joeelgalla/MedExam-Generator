import {TextLayer, type PDFDocumentProxy} from 'pdfjs-dist/legacy/build/pdf.mjs';
import {quoteRanges} from '../services/quoteRanges';
import type {Box,SourcePage} from '../services/pdfReferences';

// Resolve only the 1–5 pages in an explicit source check. Measure in a hidden
// PDF.js text layer so split runs, proportional fonts and line breaks align.
export async function locateQuotes(pdf:PDFDocumentProxy,source:SourcePage,signal:AbortSignal):Promise<SourcePage>{
  if(!source.quotes?.length)return source;
  const page=await pdf.getPage(source.page);
  signal.throwIfAborted();
  const viewport=page.getViewport({scale:2});
  const container=document.createElement('div');
  container.className='reader-text';
  container.style.cssText='position:fixed;visibility:hidden;pointer-events:none;inset:0 auto auto 0;';
  container.style.setProperty('--total-scale-factor',String(2*page.userUnit));
  document.body.appendChild(container);
  try {
    const layer=new TextLayer({textContentSource:page.streamTextContent(),viewport,container});
    // A measuring layer has no sized parent. Supply absolute dimensions even
    // in browsers without CSS round() support.
    container.style.width=viewport.width+'px';
    container.style.height=viewport.height+'px';
    await layer.render();
    signal.throwIfAborted();
    const base=container.getBoundingClientRect();
    if(!base.width || !base.height)return source;
    const marks=source.quotes.map(quote=>{
      const boxes:Box[]=[];
      const endsLine=(i:number)=>layer.textDivs[i]?.nextElementSibling?.tagName==='BR';
      for(const {index,start,end} of quoteRanges(layer.textContentItemsStr,quote,endsLine)){
        const node=layer.textDivs[index]?.firstChild;
        if(!node || node.nodeType!==Node.TEXT_NODE || end>node.textContent!.length)continue;
        const range=document.createRange();
        range.setStart(node,start);range.setEnd(node,end);
        for(const r of Array.from(range.getClientRects())){
          if(!r.width || !r.height)continue;
          const x=(r.left-base.left)/base.width,y=(r.top-base.top)/base.height;
          const w=r.width/base.width,h=r.height/base.height;
          const previous=boxes.at(-1);
          // Join adjacent glyph runs on the same line, e.g. a bold term and
          // a regular-weight value. Keep neighbouring table cells separate.
          if(previous && x>=previous[0] && Math.abs(x-previous[0]-previous[2])<.008 &&
            Math.abs(previous[1]-y)<h*.25){
            previous[2]=Math.max(previous[2],x+w-previous[0]);
          }else boxes.push([x,y,w,h]);
        }
      }
      return boxes;
    }).filter(b=>b.length>0).sort((a,b)=>a[0][1]-b[0][1]);
    return {...source,marks};
  }finally{
    container.remove();
  }
}
