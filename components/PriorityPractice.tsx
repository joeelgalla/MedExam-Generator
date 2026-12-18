import React, {useMemo, useState} from 'react';
import {ArrowRight} from 'lucide-react';
import type {Project} from '../types';
import {priorityPlan, PRIORITY_ID} from '../services/priorityPractice';

type Props={project:Project; disabled:boolean; onStart:(recent:boolean)=>void};
export function PriorityPractice({project,disabled,onStart}:Props) {
  const [recent,setRecent]=useState(false);
  const plan=useMemo(()=>priorityPlan(project),[project]);
  const active=project.activeExam.status==='active' && !!project.activeExam.questions.length;
  const paused=project.archivedExams?.find(a=>a.examId===PRIORITY_ID);
  if (!plan || (active && project.activeExam.examId===PRIORITY_ID)) return null;
  const count=plan.questions.length;
  const recentOnly=recent && !!plan.recent;
  return <section aria-label="Priority practice" className="rounded-xl bg-white border border-indigo-200 p-5">
    <div>
        <h2 className="font-semibold text-lg text-indigo-950">High priority first</h2>
        <p className="mt-1 text-sm text-slate-600">{plan.banks.map(b=>b.title).join(' · ')}</p>
    </div>
    {paused ? <p className="text-sm text-slate-700 mt-3">{paused.step?.checked||0} of {paused.questions.length} locked. Resume where you left off.</p>
      : count ? <>
        <p className="mt-3 text-sm text-slate-700 leading-relaxed">{plan.recent>0 && <strong>{plan.recent} recent questions including linked parts. </strong>}One at a time.
          {' '}Keep missed and flagged questions. Skip correct answers unless part of an unfinished case.</p>
        {plan.recent>0 && plan.recent<count &&
          <div role="group" aria-label="Priority practice length" className="mt-3 flex flex-wrap gap-2">
            {[false,true].map(short=><button type="button" key={String(short)} aria-pressed={short===recentOnly}
              className={'rounded-lg px-3 py-2 border text-sm font-semibold '+(short===recentOnly?'bg-indigo-50 text-indigo-800 border-indigo-500':'border-slate-300 text-slate-600 hover:border-indigo-500')}
              onClick={()=>setRecent(short)}>{short?'Recent only · '+plan.recent:'All remaining · '+count}</button>)}
          </div>}
      </> : <p className="text-sm mt-2 text-slate-600">All caught up. You can retake either exam below.</p>}
    {active && (paused || count>0) && <p className="mt-3 text-sm text-indigo-800">Starting saves your current exam in Unfinished attempts without grading it.</p>}
    <div className="mt-4">
      {(paused || count>0) && <button type="button" className="action-primary w-full sm:w-auto" disabled={disabled}
        onClick={()=>onStart(recentOnly)}>
        {paused?'Resume priority practice':'Start priority practice'} <ArrowRight size={16}/>
      </button>}
    </div>
  </section>;
}
