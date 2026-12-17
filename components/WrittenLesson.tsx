import {correct} from '../services/responses';
import React, { useState } from 'react';
import type { ExamQuestion } from '../types';
import { letters, parseLesson, parseSheet } from '../services/writtenLesson';

export function WrittenLesson({ question, answer, standalone = false }: { question: ExamQuestion; answer?: string | null; standalone?: boolean }) {
  const lesson = parseLesson(question.explanation);
  if (!lesson || standalone) return <p className="text-sm text-slate-700 whitespace-pre-wrap leading-relaxed">{question.explanation}</p>;
  const key = question.correctAnswer;
  const order = letters.filter(k => k===answer || k===key).sort((a,b) => Number(b===answer)-Number(a===answer));
  return <div className="space-y-4 text-[15px] leading-relaxed text-slate-800 break-words">
    {lesson.title ? <h4 className="text-lg font-bold leading-snug text-slate-950">{lesson.title}</h4> :
    <div><h4 className="font-bold text-slate-950">{answer ? 'Key clue' : 'Start with this clue'}</h4>{lesson.clue}</div>}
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
    <div className="border-l-[3px] border-blue-600 pl-3">
      <h4 className="font-semibold text-slate-950">What would change the answer?</h4>
      {lesson.flip}
    </div>
    <p className="font-semibold text-slate-900">{lesson.takeaway}</p>
    <p className="text-xs text-slate-600">{lesson.sources}</p>
    {lesson.sheet && !parseSheet(lesson.sheet) && <p className="whitespace-pre-wrap">{lesson.sheet}</p>}
  </div>;
}

export function TopicSheet({text}:{text?:string}) {
  if (!text) return null;
  const sheet = parseSheet(text);
  if (!sheet) return null;
  const {sections} = sheet;
  return <details className="mb-4 rounded-xl border border-blue-200 bg-white print:hidden">
    <summary className="cursor-pointer p-4 font-semibold text-blue-900">Topic cheat sheet</summary>
    <div className="px-4 pb-4 text-[15px] text-slate-800 leading-relaxed">
      <div className="grid gap-4 md:grid-cols-2">
        {sections.map(([label,...lines],i)=><section key={i}>
          <h4 className="font-bold text-slate-950">{label}</h4>
          <ul className="ml-5 list-disc marker:text-blue-500 space-y-1 mt-1">{lines.map((line,j)=><li key={j}>{line.replace(/^[•-] /,'')}</li>)}</ul>
        </section>)}
      </div>
    </div>
  </details>;
}

type GuideProps = {
  questions: ExamQuestion[];
  initialQuestion?: number;
  onQuestion?: (n:number)=>void;
  answers: Record<number,string>;
  flagged: number[];
  submitted: boolean;
  children: (q: ExamQuestion, i: number) => React.ReactNode;
};

export function GuidedReview({questions,answers,flagged,submitted,children,initialQuestion=0,onQuestion}:GuideProps) {
  const [mode,setMode] = useState<'needs'|'each'|'list'>('each');
  const [page,setPage] = useState(()=>submitted && Number.isInteger(initialQuestion) &&
    initialQuestion>0 && initialQuestion<=questions.length ? initialQuestion-1 : 0);
  const top = React.useRef<HTMLDivElement>(null);
  const sheet = submitted && parseLesson(questions[0]?.explanation)?.sheet;
  if (!(submitted && questions[0]?.personalSource) && (!sheet || !parseSheet(sheet))) return <>{questions.map(children)}</>;
  const all = questions.map((_,i)=>i);
  const needs = all.filter(i=>!correct(questions[i],answers[questions[i].id]) || flagged.includes(questions[i].id));
  const ids = mode==='needs' && needs.length ? needs : all;
  const current = Math.min(page,ids.length-1);
  const move = (i:number) => {
    setPage(i);
    onQuestion?.(ids[i]+1);
    top.current?.focus({preventScroll:true});
    top.current?.scrollIntoView({block:'start'});
  };
  const nav = <div className="flex items-center justify-between gap-2 print:hidden">
    <button type="button" className="action-secondary disabled:opacity-40" disabled={current===0} onClick={()=>move(current-1)}>Previous</button>
    <select className="text-sm font-medium text-slate-700 py-2 rounded-md bg-transparent" aria-label="Review question"
      value={current} onChange={e=>move(Number(e.target.value))}>
      {ids.map((n,i)=><option key={n} value={i}>{mode==='needs'?'Q'+(n+1)+' · ':''}{i+1} of {ids.length}</option>)}
    </select>
    <button type="button" className="action-primary" onClick={()=>move((current+1)%ids.length)}>{current+1===ids.length?'First question':'Next'}</button>
  </div>;
  return <>
    <div className="scroll-mt-32 print:hidden" tabIndex={-1} ref={top}>
      <TopicSheet text={sheet}/>
      <div className="flex flex-wrap gap-2 mb-4">
        {(['each','needs','list'] as const).map(key=><button type="button" key={key} disabled={key==='needs' && !needs.length}
          className={'rounded-lg px-3 py-2 text-sm font-medium disabled:opacity-50 '+(key===mode?'bg-slate-900 text-white':'border border-slate-300 bg-white text-slate-700')}
          aria-pressed={key===mode} onClick={()=>{setMode(key);setPage(0);onQuestion?.(key==='needs'?needs[0]+1:1);}}>
          {key==='needs'?'Needs review ('+needs.length+')':key==='each'?'One at a time':'Full list'}
        </button>)}
      </div>
      {mode!=='list' && nav}
    </div>
    {questions.map((q,i)=><div key={q.id} className={mode==='list'||ids[current]===i?'':'hidden print:block'}>{children(q,i)}</div>)}
    {mode!=='list' && nav}
  </>;
}
