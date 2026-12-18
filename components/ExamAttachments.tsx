import React, {useRef, useState} from 'react';
import {Paperclip, X} from 'lucide-react';
import type {SavedExam} from '../types';
import {QuestionFigure} from './QuestionFigure';

export function ExamAttachments({items}: {items: SavedExam['attachments']}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [opened, setOpened] = useState(false);
  const [index, setIndex] = useState(0);
  if (!items?.length) return null;
  const selected = items[index] ?? items[0];
  return <>
    <button type="button" aria-haspopup="dialog" className="action-secondary flex items-center gap-2 text-sm"
      onClick={()=>{setOpened(true); dialog.current?.showModal();}}>
      <Paperclip size={16} aria-hidden/> Attachments
    </button>
    <dialog ref={dialog} aria-label="Exam attachments" onClose={e=>{if (e.target===e.currentTarget) setOpened(false);}}
      className="m-auto w-[96vw] max-w-4xl max-h-[92dvh] overflow-auto rounded-xl bg-white shadow-xl backdrop:bg-slate-950/50">
      <div className="sticky top-0 z-10 border-b border-slate-200 bg-white px-4 py-3">
        <div className="flex items-center justify-between gap-3">
          <h2 className="font-semibold text-slate-900">Attachments</h2>
          <button type="button" aria-label="Close attachments" className="p-2 rounded hover:bg-slate-100" onClick={()=>dialog.current?.close()}><X size={19}/></button>
        </div>
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Reference sheets">
          {items.map((item,i)=><button key={i} type="button" aria-pressed={selected===item}
            onClick={()=>{setIndex(i);if(dialog.current)dialog.current.scrollTop=0;}}
            className={'rounded-lg border px-3 py-2 text-sm font-medium '+(selected===item?'bg-blue-700 border-blue-700 text-white':'bg-white border-slate-200 text-slate-700 hover:bg-slate-50')}>{item.label}</button>)}
        </div>
      </div>
      {opened && <div aria-live="polite" className="px-5 py-4 text-left">
        <h3 className="font-bold text-slate-900">{selected.label}</h3>
        {selected.text && <p className="whitespace-pre-line mt-2 text-sm leading-relaxed text-slate-700">{selected.text}</p>}
        {selected.figureSha256 && <QuestionFigure key={selected.figureSha256} hash={selected.figureSha256} label={selected.label}/>}
      </div>}
    </dialog>
  </>;
}
