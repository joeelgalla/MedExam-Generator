import type { ActiveExamState, ExamQuestion, Project, SavedExam } from '../types.ts';
import { caseOrder } from './answerFeedback.ts';
import { correct } from './responses.ts';
import { beginProjectExam, emptyExam } from './projectWorkflow.ts';
import { MAX_SAVED_QUESTIONS } from './privatePractice.ts';

// A practice attempt has its own frozen order and score. It never becomes a
// third saved paper, or marks either of the source papers complete.
export const PRIORITY_ID = 'practice:high-priority';
export const PRIORITY_TITLE = 'High priority first';

export function priorityBank(banks: SavedExam[] | undefined, itemId?: string) {
  return itemId ? banks?.find(b => !b.retired && b.studyPriority?.[itemId]?.tags) : undefined;
}

export function priorityAttachments(banks: SavedExam[] | undefined) {
  const unique = new Map<string, NonNullable<SavedExam['attachments']>[number]>();
  for (const b of banks || []) {
    if (!b.retired && b.studyPriority) for (const a of b.attachments || []) {
      unique.set(JSON.stringify([a.label, a.text, a.figureSha256]), a);
    }
  }
  return [...unique.values()];
}

export type PriorityChoice = boolean | {newFrom:string};

// An earlier selection can have been set aside before a larger run was
// submitted. Do not offer the empty subset as the next exam. Keep every
// snapshot with work, and keep legitimate retry sets (misses and linked parts).
export function coveredPriority(p: Project,a: ActiveExamState) {
  if(a.examId!==PRIORITY_ID || a.status!=='active' || !a.attemptId || !a.step ||
    a.step.checked || a.step.at || a.flaggedQuestions?.length || Object.keys(a.userAnswers).length ||
    a.recoveredFromAttemptId || !a.questions.length)return false;
  return p.examHistory.some(h=>{
    if(h.examId!==PRIORITY_ID || h.questions.length<=a.questions.length)return false;
    const taken=new Map(h.questions.map(q=>[q.metadata.itemId,q]));
    const covered=new Set<string|number>(),retry=new Set<string|number>();
    for(const q of a.questions){
      const t=q.metadata.itemId && taken.get(q.metadata.itemId);
      if(!t || !h.answers[t.id] || t.vignette!==q.vignette || t.leadIn!==q.leadIn ||
        t.figureSha256!==q.figureSha256 || t.correctAnswer!==q.correctAnswer ||
        t.responseType!==q.responseType || Object.keys(t.options).length!==Object.keys(q.options).length ||
        Object.keys(t.options).some(k=>t.options[k]!==q.options[k]))return false;
      const key=q.metadata.caseId || q.id;
      covered.add(key);
      if(!correct(t,h.answers[t.id]) || h.flaggedQuestions?.includes(t.id))retry.add(key);
    }
    return covered.size>retry.size;
  });
}

// Derive the overview without writing on page load. The previous snapshot
// travels intact into the archive only if another selection is started.
export function priorityOverview(p:Project):Project {
  if(!coveredPriority(p,p.activeExam))return p;
  return {...p,archivedExams:[...(p.archivedExams||[]),p.activeExam],
    activeExam:{...emptyExam(),selectedSectionIds:p.activeExam.selectedSectionIds}};
}

function previousWork(p: Project) {
  const answered=new Set<string>();
  const reviewed = new Map<string, boolean>();
  const topicMisses = new Set<string>();
  function record(q: ExamQuestion, answer: string | undefined, flagged: boolean) {
    const id = q.metadata.itemId;
    if (!id) return;
    if(answer)answered.add(id);
    const passed = !!answer && !flagged && correct(q, answer);
    reviewed.set(id, passed);
    if (!passed && q.metadata.topicId) topicMisses.add(q.metadata.topicId);
  }
  for (const a of [...p.examHistory].sort((a,b)=>Date.parse(a.date)-Date.parse(b.date))) {
    for (const q of a.questions) record(q, a.answers[q.id], !!a.flaggedQuestions?.includes(q.id));
  }
  // Only checked answers have been graded. A tentative selection in a full
  // test must never be revealed as correct by the next session's ordering.
  for (const a of [...(p.archivedExams || []), p.activeExam]) {
    if (a.status !== 'active' || !a.step) continue;
    for (const index of caseOrder(a.questions).slice(0,a.step.checked)) {
      const q = a.questions[index];
      if (q) record(q, a.userAnswers[q.id], a.flaggedQuestions.includes(q.id));
    }
  }
  return {reviewed, topicMisses, answered};
}

export function priorityPlan(p: Project, recentOnly=false) {
  const banks = (p.savedExams || []).filter(b=>!b.retired && b.studyPriority);
  if (!banks.length) return null;
  const {reviewed,topicMisses,answered}=previousWork(p);
  const seen=new Set<string>();
  const groups: {bankId:string; rank:number; need:number; index:number; questions:ExamQuestion[]}[]=[];
  for (const [bankNo,bank] of banks.entries()) {
    const linked = new Map<string, typeof groups[number]>();
    for (const q of bank.questions) {
      const {itemId,caseId,topicId} = q.metadata;
      const info = itemId && bank.studyPriority?.[itemId];
      if (!info || !itemId || !q.personalSource || seen.has(itemId)) continue;
      seen.add(itemId);
      let group = caseId ? linked.get(caseId) : undefined;
      if (!group) {
        group = {bankId:bank.examId,rank:7,need:2,index:groups.length,questions:[]};
        groups.push(group);
        if (caseId) linked.set(caseId, group);
      }
      group.rank = Math.min(group.rank, info.rank);
      group.need = Math.min(group.need, reviewed.get(itemId)===false ? 0 : topicId && topicMisses.has(topicId) ? 1 : 2);
      // Namespacing keeps unrelated cases apart even if files reused labels.
      const label=caseId?.startsWith('related-')?'related-':'case-';
      group.questions.push(!caseId ? q : {...q,metadata:{...q.metadata,caseId:label+bankNo+'-'+group.index}});
    }
  }
  // Keep a partial case intact. Otherwise a linked part might be missing
  // essential context, or another part's feedback could give it away.
  groups.sort((a,b)=>a.rank-b.rank || a.need-b.need);
  const remaining=groups.filter(g=>g.questions.some(q=>!reviewed.get(q.metadata.itemId!)));
  // Separate unseen questions from the optional retry queue. Keep group order
  // and IDs for all outstanding siblings, even across earlier short attempts.
  const byBank=banks.map(bank=>{
    const questions=groups.filter(g=>g.bankId===bank.examId).flatMap(g=>g.questions);
    const fresh=questions.filter(q=>!answered.has(q.metadata.itemId!));
    return {bank,total:questions.length,fresh};
  });
  const recent=remaining.filter(g=>g.rank<=3);
  const selected=recentOnly?recent:remaining;
  const questions=selected.flatMap(g=>g.questions).map((q,i)=>({...q,id:i+1}));
  return {questions,byBank,recent:recent.reduce((n,g)=>n+g.questions.length,0),banks};
}

export function startPriority(project: Project, choice:PriorityChoice=false, now=Date.now()):Project {
  const p=priorityOverview(project);
  const a=p.activeExam;
  const running=a.status==='active' && a.questions.length>0;
  if (running && a.examId===PRIORITY_ID) return p;
  const archived=[...(p.archivedExams||[])];
  const index=typeof choice==='object' ? -1 : archived.findIndex(x=>x.examId===PRIORITY_ID && !coveredPriority(p,x));
  const prior=index<0 ? undefined : archived.splice(index,1)[0];
  if (running) {
    if (!a.attemptId) throw new Error('Save the unfinished attempt first.');
    archived.push(a);
  }
  if (prior) return {...p,archivedExams:archived,activeExam:prior};
  const plan=priorityPlan(p,choice===true);
  const source=typeof choice==='object' ? plan?.byBank.find(b=>b.bank.examId===choice.newFrom) : undefined;
  const questions=typeof choice==='object' ? source?.fresh.map((q,i)=>({...q,id:i+1})) : plan?.questions;
  if (!questions?.length) throw new Error('No remaining priority questions.');
  if (questions.length>MAX_SAVED_QUESTIONS) throw new Error('Choose recent questions only for this large project.');
  const exam:SavedExam={format:'medexam-exam',version:1,examId:PRIORITY_ID,
    title:source ? source.bank.title+' · New questions' : PRIORITY_TITLE,
    instructions:'',durationMinutes:questions.length*2,questions};
  const fresh:ActiveExamState={...emptyExam(),selectedSectionIds:a.selectedSectionIds};
  return beginProjectExam({...p,archivedExams:archived,activeExam:fresh},exam,now,true);
}
