import React, {useState} from 'react';
import {ArrowRight, BookOpen} from 'lucide-react';
import type {ExamAttempt, Project} from '../types';
import {coveredPriority, priorityPlan, PRIORITY_ID, type PriorityChoice} from '../services/priorityPractice';

type Props={
  project:Project; plan:ReturnType<typeof priorityPlan>; latest?:ExamAttempt; disabled:boolean;
  onStart:(choice:PriorityChoice)=>void; onReview:(id:string)=>void;
};

export function PriorityPractice({project,plan,latest,disabled,onStart,onReview}:Props) {
  const [recent,setRecent]=useState(false);
  const active=project.activeExam.status==='active' && !!project.activeExam.questions.length;
  const running=active && project.activeExam.examId===PRIORITY_ID;
  const paused=project.archivedExams?.find(a=>a.examId===PRIORITY_ID && !coveredPriority(project,a));
  if (!plan || (running && !latest))return null;
  const count=plan.questions.length;
  const recentOnly=recent && !!plan.recent;
  const practice=<>
    {paused ? <p className="text-sm text-slate-700 mt-3">{paused.step?.checked||0} of {paused.questions.length} locked. Resume where you left off.</p>
      : count ? <>
        <p className="mt-3 text-sm text-slate-700 leading-relaxed">{plan.recent>0 && <strong>{plan.recent} recent questions including linked parts. </strong>}One at a time.
          {' '}Keep missed and flagged questions. Skip correct answers unless part of an unfinished case.</p>
        {plan.recent>0 && plan.recent<count &&
          <div role="group" aria-label="Priority practice length" className="mt-3 flex flex-wrap gap-2">
            {[false,true].map(short=><button type="button" key={String(short)} aria-pressed={short===recentOnly}
              className={'rounded-lg px-3 py-2 border text-sm font-semibold '+(short===recentOnly?'bg-indigo-50 text-indigo-800 border-indigo-500':'border-slate-300 text-slate-600 hover:bg-slate-50')}
              onClick={()=>setRecent(short)}>{short?'Recent only · '+plan.recent:'All remaining · '+count}</button>)}
          </div>}
      </> : <p className="text-sm mt-2 text-slate-600">All caught up. You can retake either exam below.</p>}
    {(paused || count>0) && <div className="mt-4">
      <button type="button" className="action-primary w-full sm:w-auto" disabled={disabled}
        onClick={()=>onStart(recentOnly)}>
        {paused?'Resume priority practice':'Start priority practice'} <ArrowRight size={16}/>
      </button>
    </div>}
  </>;
  return <section aria-label="Priority practice" className="rounded-xl bg-white border border-indigo-200 p-5">
    <div className="flex items-center justify-between gap-3 flex-wrap">
      <h2 className="font-semibold text-lg text-indigo-950">High priority first</h2>
      {latest && <button type="button" className="action-secondary" onClick={()=>onReview(latest.id)}>
        <BookOpen size={16}/> Review {latest.score}/{latest.totalQuestions}
      </button>}
    </div>
    {!latest && <p className="mt-1 text-sm text-slate-600">{plan.banks.map(b=>b.title).join(' · ')}</p>}
    {!running && latest && <>
      <p className="mt-2 text-sm text-slate-600">Your priority questions came from these exams. Start with new questions only, in priority order.</p>
      <ul className="mt-3 divide-y border-y border-slate-200">{plan.byBank.map(({bank,total,fresh})=>
        <li key={bank.examId} className="flex flex-wrap items-center justify-between gap-3 py-3">
          <div>
            <h3 className="font-semibold">{bank.title}</h3>
            <p className="text-sm text-slate-600">{total-fresh.length} of {total} answered across attempts</p>
          </div>
          {fresh.length>0 ? <button type="button" className="action-primary" disabled={disabled}
            onClick={()=>onStart({newFrom:bank.examId})}>Start {fresh.length} new <ArrowRight size={16}/></button>
            : <span className="text-sm text-emerald-800">All answered</span>}
        </li>)}
      </ul>
    </>}
    {active && !running && (paused || count>0) && <p className="mt-3 text-sm text-indigo-800">Starting saves your current exam in Unfinished attempts without grading it.</p>}
    {!running && (!latest || paused ? practice : count>0 && <details className="mt-3 text-sm">
      <summary className="cursor-pointer text-slate-600">Mixed practice including missed and flagged questions</summary>
      {practice}
    </details>)}
  </section>;
}
