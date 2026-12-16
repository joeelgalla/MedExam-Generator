// Page positions are 1-based PDF indices. The first printed page may follow front matter.
// Coordinates are fractions of the original page, independent of screen size and zoom.
export type Box = [number, number, number, number]; // left, top, width, height
export type SourcePage = { doc: number; page: number; citation?: number; marks: Box[][]; quotes?:string[] };
export type ReaderDocument = {
  title: string;
  sha256: string;
  bytes: number;
  offset: number;
  sizes: [number,number][];
  files: Record<string,number>;
};
export type ReaderIndex = {
  version: 1;
  documents: ReaderDocument[];
  items: Record<string, SourcePage[]>;
};
export type PdfLibrary = { index:ReaderIndex; load:(doc:ReaderDocument,signal:AbortSignal,progress:(n:number)=>void)=>Promise<Uint8Array> };
export type Passage = { doc:number; page:number; boxes:Box[] };

export function validIndex(value:unknown):value is ReaderIndex {
  const idx=value as ReaderIndex;
  const integer=(n:number)=>Number.isSafeInteger(n)&&n>0;
  return idx?.version===1 && Array.isArray(idx.documents) && idx.documents.length>0 &&
    idx.documents.every(d=>d && typeof d.title==='string' && /^[0-9a-f]{64}$/.test(d.sha256) &&
      integer(d.bytes) && Number.isInteger(d.offset) && d.offset>=0 && Array.isArray(d.sizes) &&
      d.sizes.length>d.offset && d.sizes.every(s=>Array.isArray(s) && s.length===2 &&
        s.every(n=>Number.isFinite(n)&&n>0&&n<20000) && s[1]/s[0]<20) &&
      d.files && Object.values(d.files).every(n=>integer(n)&&n<=d.sizes.length)) &&
    !!idx.items && Object.values(idx.items).every(pages=>Array.isArray(pages) && pages.every((p:SourcePage)=>
      p && Number.isInteger(p.doc) && integer(p.page) && idx.documents[p.doc]?.sizes.length>=p.page &&
      Array.isArray(p.marks) && p.marks.every(mark=>Array.isArray(mark) && mark.length>0 &&
        mark.every(b=>Array.isArray(b)&&b.length===4&&b.every(n=>Number.isFinite(n)&&n>=0&&n<=1)&&
          b[2]>0 && b[3]>0 && b[0]+b[2]<=1.0001 && b[1]+b[3]<=1.0001))));
}

export function pageForFile(index:ReaderIndex, fileId:string):SourcePage|undefined {
  const doc=index.documents.findIndex(d=>Object.hasOwn(d.files,fileId));
  return doc<0 ? undefined : {doc,page:index.documents[doc].files[fileId],marks:[]};
}

export function pagesForItem(index:ReaderIndex, itemId?:string):SourcePage[] {
  return itemId && Object.hasOwn(index.items,itemId) ? index.items[itemId] : [];
}

// Follow the original citation order across documents. Within one document, use page order.
export function passagesFor(pages:SourcePage[]): Passage[] {
  const docs=[...new Set(pages.map(p=>p.doc))];
  return docs.flatMap(doc=>pages.filter(p=>p.doc===doc).sort((a,b)=>a.page-b.page)
    .flatMap(p=>p.marks.map(boxes=>({doc,page:p.page,boxes}))));
}

export function wrapPassage(current:number,step:number,total:number) {
  if(!total)return -1;
  if(current<0)return step<0?total-1:0;
  return ((current+step)%total+total)%total;
}

export function pageLabel(doc:ReaderDocument,page:number) {
  return page>doc.offset ? String(page-doc.offset) : 'PDF '+page;
}

// During normal browsing all arrows keep their native behaviour.
export function passageStep(key:string, enabled:boolean, targetTag:string, shift:boolean) {
  if(!enabled || ['INPUT','SELECT','TEXTAREA'].includes(targetTag))return 0;
  if(key==='ArrowRight'||key==='ArrowDown')return 1;
  if(key==='ArrowLeft'||key==='ArrowUp')return -1;
  if(key==='Enter' && targetTag!=='BUTTON' && targetTag!=='A')return shift?-1:1;
  return 0;
}

export function pageLayout(doc:ReaderDocument,width:number) {
  let height=16;
  const pages=doc.sizes.map(([w,h])=>{
    const result={top:height,height:Math.round(width*h/w)};
    height+=result.height+16;
    return result;
  });
  return {pages,height};
}

export function pageAt(pages:{top:number}[],position:number) {
  let low=0,high=pages.length;
  while(low+1<high){
    const mid=(low+high)>>>1;
    if(pages[mid].top<=position)low=mid;
    else high=mid;
  }
  return low+1;
}

export async function verifyDocument(doc:ReaderDocument, bytes:Uint8Array) {
  const digest=await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>);
  const sha=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
  if(bytes.length!==doc.bytes||sha!==doc.sha256)throw new Error('The file does not match this edition. Try loading it again.');
  return bytes;
}

// Each part is a separately encoded piece of the same original PDF. Never show
// a partial download, or accept an out-of-order join.
export function appendPart(buffer:Uint8Array,offset:number,expected:number,row:{part:number;payload:string}){
  if(row.part!==expected || !row.payload)throw new Error('Missing PDF data.');
  const binary=atob(row.payload);
  if(!binary.length || offset+binary.length>buffer.length)throw new Error('Invalid PDF size.');
  for(let i=0;i<binary.length;i++)buffer[offset+i]=binary.charCodeAt(i);
  return offset+binary.length;
}
