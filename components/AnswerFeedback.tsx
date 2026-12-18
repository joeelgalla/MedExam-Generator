import React, {useRef} from 'react';
import {ArrowLeft, ArrowRight, ListChecks, BookOpenCheck} from 'lucide-react';
import type {ActiveExamState, ExamQuestion} from '../types';
import {stepView, type StepAction} from '../services/answerFeedback';

export function FeedbackChoice({each, choose}: {each:boolean; choose:(each:boolean)=>void}) {
  return <fieldset className="mb-5">
    <legend className="sr-only">Exam mode</legend>
    <div className="flex flex-wrap gap-2">
      {[false,true].map(value=>{
        const Icon=value ? BookOpenCheck : ListChecks;
        return <button type="button" key={String(value)} aria-pressed={each===value} onClick={()=>choose(value)}
          className={'flex items-center justify-center gap-2 rounded-lg border px-3 py-2.5 text-sm font-semibold focus-visible:ring-2 '+(each===value?'bg-blue-700 border-blue-700 text-white':'bg-white border-slate-300 hover:border-blue-600 text-slate-700')}>
          <Icon size={17}/>{value?'One at a time':'Full test'}
        </button>;
      })}
    </div>
    <p className="mt-2 text-sm text-slate-600">{each
      ? 'Get feedback after each answer or linked case. Pause anytime and see your score at the end.'
      : 'See all questions, use the pacing timer and review answers after you finish.'}</p>
  </fieldset>;
}

type Props = {
  exam: ActiveExamState; disabled:boolean;
  move:(action:StepAction)=>void; pause:()=>void; finish:()=>void;
  children:(q:ExamQuestion, index:number, reveal:boolean, locked:boolean)=>React.ReactNode;
};

export default function AnswerFeedback({exam, disabled, move, pause, finish, children}:Props) {
  const top = useRef<HTMLDivElement>(null);
  const step=stepView(exam);
  if (!step) return null;
  const {question,index,at,checked,end,start,count,last,locked,reveal}=step;
  const linked=end>start;
  const related=question.metadata.caseId?.startsWith('related-');
  const advance=(action:StepAction)=>{
    if (action==='blank' && !window.confirm('Leave this question blank? It will count as incorrect.')) return;
    move(action);
    if (action==='check' && !linked) return;
    requestAnimationFrame(()=>{
      top.current?.focus({preventScroll:true});
      top.current?.scrollIntoView({block:'start'});
    });
  };
  const next=locked && last
    ? <button type="button" className="action-primary" disabled={disabled} onClick={finish}>Finish exam &amp; see grade</button>
    : <button type="button" className="action-primary" disabled={disabled} onClick={()=>advance('next')}>Next question <ArrowRight size={16}/></button>;
  return <div ref={top} tabIndex={-1} className="scroll-mt-36 outline-none">
    <div className="mb-4 print:hidden">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <strong className="text-sm text-blue-800" aria-live="polite">Question {at+1} of {count}{linked?(related?' · Linked question ':' · Case part ')+(at-start+1)+' of '+(end-start+1):''}</strong>
        <button type="button" className="action-quiet" disabled={disabled} onClick={pause}>Pause &amp; save</button>
      </div>
      <div className="h-1.5 rounded-full overflow-hidden bg-slate-200 mt-2"><div className="h-full bg-blue-600" style={{width:(100*checked/count)+'%'}}/></div>
      {linked && !reveal && <p className="text-sm mt-2 text-slate-600">Feedback opens when you lock all {end-start+1} answers {related?'in this group. The patients may differ.':'in this case.'}</p>}
    </div>
    {children(question,index,reveal,locked)}
    <div className="flex flex-wrap items-center justify-between gap-3 pb-16 print:hidden">
      <button type="button" className="action-secondary" disabled={disabled||!at} onClick={()=>advance('back')}><ArrowLeft size={16}/>Previous</button>
      {locked ? next : exam.userAnswers[question.id]
        ? <button type="button" className="action-primary" disabled={disabled} onClick={()=>advance('check')}>{end>at?'Lock & continue':linked?(related?'Check answers':'Check case'):'Check answer'}</button>
        : <button type="button" className="action-secondary" disabled={disabled} onClick={()=>advance('blank')}>Leave blank</button>}
    </div>
  </div>;
}
