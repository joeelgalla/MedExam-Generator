import {quoteBoundary} from '../lib/quoteBoundary.ts';

// Keep positions in the original PDF.js runs after folding whitespace and
// typographic variants. Preserve numerical boundaries, signs and superscripts.
function normalize(s:string){
  return s.replace(/[\ufb00-\ufb06]/g,c=>c.normalize('NFKC')).replace(/[\u00ad\u200b\ufeff]/g,'')
    .replace(/[‘’]/g,"'").replace(/[“”]/g,'"').replace(/[–—−]/g,'-').replace(/\s+/g,' ');
}

export function quoteRanges(runs:string[],quote:string,endsLine:(i:number)=>boolean=()=>false) {
  const needle=normalize(quote).trim();
  if(!needle)return [];
  const positions:{index:number;start:number;end:number}[]=[];
  let haystack='';
  runs.forEach((s,index)=>{
    let start=0;
    const add=(value:string,end:number)=>{
      if(value===' '&&haystack.endsWith(' '))return;
      haystack+=value;
      for(let j=0;j<value.length;j++)positions.push({index,start,end});
    };
    for(const char of s){
      const end=start+char.length;
      add(normalize(char),end);
      start=end;
    }
    if(!s || endsLine(index))add(' ',start);
  });
  let offset=haystack.indexOf(needle);
  while(offset>=0 && !quoteBoundary(haystack,offset,offset+needle.length)){
    offset=haystack.indexOf(needle,offset+1);
  }
  if(offset<0)return [];
  const first=positions[offset],last=positions[offset+needle.length-1];
  return runs.slice(first.index,last.index+1).map((run,i)=>{
    const index=i+first.index;
    return {index,start:index===first.index?first.start:0,end:index===last.index?last.end:run.length};
  }).filter(r=>r.end>r.start && runs[r.index].trim());
}
