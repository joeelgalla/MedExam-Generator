import React, { useState } from 'react';
import type { ExamQuestion } from '../types';
import { letters, parseLesson, parseSheet } from '../services/writtenLesson';

export function WrittenLesson({ question, answer, standalone = false }: { question: ExamQuestion; answer?: string | null; standalone?: boolean }) {
  const lesson = parseLesson(question.explanation);
  if (!lesson || standalone) return <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">{question.explanation}</p>;
  const key = question.correctAnswer;
  const order = letters.filter(k => k===answer || k===key).sort((a,b) => Number(b===answer)-Number(a===answer));
  return <div className="space-y-4 text-[15px] leading-relaxed text-slate-800 break-words">
    <div><h4 className="font-bold text-slate-950">{answer ? 'Key clue' : 'Start with this clue'}</h4>{lesson.clue}</div>
    <p>{lesson.why}</p>
    <div className="space-y-2" aria-label="Why each option fits or falls short">
      {[...order, ...letters.filter(k => k!==answer && k!==key)].map(k =>
        <div key={k} className={'rounded-lg p-3 border '+(k===key?'bg-emerald-50 border-emerald-200':k===answer?'bg-amber-50 border-amber-200':'bg-white border-slate-200')}>
          <div className="font-semibold">{k}. {question.options[k]}</div>
          {(k===key || k===answer) && <div className={'text-xs font-bold mt-0.5 '+(k===key?'text-emerald-800':'text-amber-900')}>
            {k===answer ? (k===key ? 'Your answer · Correct' : 'Your answer') : 'Correct answer'}
          </div>}
          <p className="mt-1">{lesson.reasons[letters.indexOf(k)]}</p>
        </div>)}
    </div>
    <div><h4 className="font-bold">What would change the answer?</h4>{lesson.flip}</div>
    <p className="border-l-4 border-blue-600 pl-3 font-medium text-blue-950">{lesson.takeaway}</p>
    <p className="text-xs text-slate-600">{lesson.sources}</p>
    {lesson.sheet && !parseSheet(lesson.sheet) && <p className="whitespace-pre-wrap">{lesson.sheet}</p>}
  </div>;
}

export function TopicSheet({text}:{text?:string}) {
  const [index, setIndex] = useState(0);
  if (!text) return null;
  const sheet = parseSheet(text);
  if (!sheet) return null;
  const {sections, steps} = sheet;
  const current = Math.min(index, steps.length - 1);
  const [title,...body] = steps[current];
  const bars = current === steps.length-1 && sheet.finalBars ? sheet.finalBars : sheet.bars;
  // Keep one scale when the example changes. A fixed value should never move.
  const max = Math.max(0, ...[...sheet.bars || [], ...sheet.finalBars || []].map(b=>b.value));
  return <details className="mb-4 rounded-xl border border-blue-200 bg-white print:hidden">
    <summary className="cursor-pointer p-4 font-semibold text-blue-900">Topic cheat sheet &amp; worked example</summary>
    <div className="px-4 pb-4 text-[15px] text-slate-800 leading-relaxed">
      <div className="grid gap-4 md:grid-cols-2">
        {sections.map(([label,...lines],i)=><section key={i}>
          <h4 className="font-bold text-slate-950">{label}</h4>
          <ul className="ml-5 list-disc marker:text-blue-500 space-y-1 mt-1">{lines.map((line,j)=><li key={j}>{line.replace(/^[•-] /,'')}</li>)}</ul>
        </section>)}
      </div>
      <section className="mt-5 rounded-xl bg-blue-50 p-4">
        <div aria-live="polite" aria-atomic="true">
          <div className="text-sm font-semibold text-blue-800">Worked example · {current+1} of {steps.length}</div>
          <h4 className="font-bold mt-2">{title}</h4><p>{body.join(' ')}</p>
          {bars && !!max && current>0 && <div className="my-3 space-y-2">
            {bars.map(({label,value,unit},i)=><div key={i}>
              <div className="flex flex-wrap justify-between gap-x-2 text-sm"><span>{label}</span><strong>{value} {unit}</strong></div>
              <div className="rounded h-2.5 bg-white mt-1"><div className={'rounded h-2.5 motion-safe:transition-all motion-safe:duration-500 '+(i?'bg-slate-600':'bg-blue-600')} style={{width:(100*value/max)+'%'}} /></div>
            </div>)}
          </div>}
        </div>
        <div className="mt-4 flex justify-between gap-2">
          <button type="button" className="action-secondary disabled:opacity-40" disabled={!current} onClick={()=>setIndex(current-1)}>Back</button>
          <button type="button" className="action-primary" onClick={()=>setIndex((current+1)%steps.length)}>{current+1===steps.length?'Start over':'Next step'}</button>
        </div>
      </section>
    </div>
  </details>;
}

type GuideProps = {
  questions: ExamQuestion[];
  answers: Record<number,string>;
  flagged: number[];
  submitted: boolean;
  children: (q: ExamQuestion, i: number) => React.ReactNode;
};

export function GuidedReview({questions,answers,flagged,submitted,children}:GuideProps) {
  const [mode,setMode] = useState<'needs'|'each'|'list'>('each');
  const [page,setPage] = useState(0);
  const top = React.useRef<HTMLDivElement>(null);
  const sheet = submitted && parseLesson(questions[0]?.explanation)?.sheet;
  if (!sheet || !parseSheet(sheet)) return <>{questions.map(children)}</>;
  const all = questions.map((_,i)=>i);
  const needs = all.filter(i=>answers[questions[i].id]!==questions[i].correctAnswer || flagged.includes(questions[i].id));
  const ids = mode==='needs' && needs.length ? needs : all;
  const current = Math.min(page,ids.length-1);
  const move = (i:number) => {
    setPage(i);
    top.current?.focus({preventScroll:true});
    top.current?.scrollIntoView({block:'start'});
  };
  const nav = <div className="flex items-center justify-between gap-2 print:hidden">
    <button type="button" className="action-secondary disabled:opacity-40" disabled={current===0} onClick={()=>move(current-1)}>Previous</button>
    <span aria-live="polite" className="text-sm font-medium text-slate-700">{current+1} of {ids.length}</span>
    <button type="button" className="action-primary" onClick={()=>move((current+1)%ids.length)}>{current+1===ids.length?'First question':'Next'}</button>
  </div>;
  return <>
    <div className="scroll-mt-32 print:hidden" tabIndex={-1} ref={top}>
      <TopicSheet text={sheet}/>
      <div className="flex flex-wrap gap-2 mb-4">
        {(['each','needs','list'] as const).map(key=><button type="button" key={key} disabled={key==='needs' && !needs.length}
          className={'rounded-lg px-3 py-2 text-sm font-medium disabled:opacity-50 '+(key===mode?'bg-slate-900 text-white':'border border-slate-300 bg-white text-slate-700')}
          aria-pressed={key===mode} onClick={()=>{setMode(key);setPage(0)}}>
          {key==='needs'?'Needs review ('+needs.length+')':key==='each'?'One at a time':'Full list'}
        </button>)}
      </div>
      {mode!=='list' && nav}
    </div>
    {questions.map((q,i)=><div key={q.id} className={mode==='list'||ids[current]===i?'':'hidden print:block'}>{children(q,i)}</div>)}
    {mode!=='list' && nav}
  </>;
}
