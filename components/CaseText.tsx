import React from 'react';

// Optional plain-text reference grid. Fall back to the entire original text
// if even one row is incomplete. Keep text selectable in each cell.
function readGrid(text: string) {
  const parts = text.replace(/\r\n/g,'\n').split('\n\n');
  if (parts.length !== 2) return null;
  const [heading, ...lines] = parts[1].split('\n');
  const start = heading.lastIndexOf(' at ');
  if (start < 1) return null;
  const columns = heading.slice(start+4).split(' / ');
  if (columns.length < 2 || columns.length > 4 || columns.some(c => !c.trim())) return null;
  const groups: { label: string; rows: string[][] }[] = [];
  for (const line of lines) {
    const split = line.indexOf(': ');
    if (split < 0) {
      if (!line.trim() || line.includes(' / ')) return null;
      groups.push({label:line,rows:[]});
    } else {
      const values = line.slice(split+2).split(' / ');
      if (!split || !groups.length || values.length !== columns.length || values.some(v => !v.trim())) return null;
      groups[groups.length-1].rows.push([line.slice(0,split), ...values]);
    }
  }
  if (!groups.length || groups.some(g => !g.rows.length)) return null;
  return {intro:parts[0],caption:heading.slice(0,start),columns,groups};
}

type Props = { text:string; mark?:(field:string, value:string)=>React.ReactNode };

export function CaseText({text,mark=(_,value)=>value}: Props) {
  const grid = readGrid(text);
  return <>
    <p className="whitespace-pre-wrap leading-relaxed">{mark('vignette',grid ? grid.intro : text)}</p>
    {grid && <div className="mt-3 overflow-x-auto">
      <table className="w-full max-w-xl text-sm text-center tabular-nums">
        <caption className="font-semibold text-left pb-2">{mark('caption',grid.caption)}</caption>
        <thead><tr className="border-b"><td/>{grid.columns.map((v,i)=>
          <th key={i} scope="col" className="px-2 py-1">{mark('col-'+i,v)}</th>)}</tr></thead>
        {grid.groups.map(({label,rows},i)=><tbody key={i}>
          <tr><th scope="rowgroup" colSpan={grid.columns.length+1} className="bg-slate-100 text-left px-2 py-1.5 font-semibold">
            {mark('group-'+i,label)}
          </th></tr>
          {rows.map(([name,...row],j)=><tr className="border-b" key={j}>
            <th scope="row" className="px-2 py-1.5 text-left font-medium">{mark('row-'+i+'-'+j,name)}</th>
            {row.map((v,k)=><td className="px-2 py-1.5" key={k}>{mark('val-'+i+'-'+j+'-'+k,v)}</td>)}
          </tr>)}
        </tbody>)}
      </table>
    </div>}
  </>;
}
