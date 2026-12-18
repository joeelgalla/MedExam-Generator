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

function previousWork(p: Project) {
  const reviewed = new Map<string, boolean>();
  const topicMisses = new Set<string>();
  function record(q: ExamQuestion, answer: string | undefined, flagged: boolean) {
    const id = q.metadata.itemId;
    if (!id) return;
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
  return {reviewed, topicMisses};
}

export function priorityPlan(p: Project, recentOnly=false) {
  const banks = (p.savedExams || []).filter(b=>!b.retired && b.studyPriority);
  if (!banks.length) return null;
  const {reviewed,topicMisses}=previousWork(p);
  const seen=new Set<string>();
  const groups: {rank:number; need:number; index:number; questions:ExamQuestion[]}[]=[];
  for (const [bankNo,bank] of banks.entries()) {
    const linked = new Map<string, typeof groups[number]>();
    for (const q of bank.questions) {
      const {itemId,caseId,topicId} = q.metadata;
      const info = itemId && bank.studyPriority?.[itemId];
      if (!info || !itemId || !q.personalSource || seen.has(itemId)) continue;
      seen.add(itemId);
      let group = caseId ? linked.get(caseId) : undefined;
      if (!group) {
        group = {rank:7,need:2,index:groups.length,questions:[]};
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
  const remaining=groups.filter(g=>g.questions.some(q=>!reviewed.get(q.metadata.itemId!)))
    .sort((a,b)=>a.rank-b.rank || a.need-b.need);
  const recent=remaining.filter(g=>g.rank<=3);
  const selected=recentOnly?recent:remaining;
  const questions=selected.flatMap(g=>g.questions).map((q,i)=>({...q,id:i+1}));
  return {questions,recent:recent.reduce((n,g)=>n+g.questions.length,0),banks};
}

export function startPriority(p: Project, recentOnly=false, now=Date.now()):Project {
  const a=p.activeExam;
  const running=a.status==='active' && a.questions.length>0;
  if (running && a.examId===PRIORITY_ID) return p;
  const archived=[...(p.archivedExams||[])];
  const index=archived.findIndex(x=>x.examId===PRIORITY_ID);
  const prior=index<0 ? undefined : archived.splice(index,1)[0];
  if (running) {
    if (!a.attemptId) throw new Error('Save the unfinished attempt first.');
    archived.push(a);
  }
  if (prior) return {...p,archivedExams:archived,activeExam:prior};
  const plan=priorityPlan(p,recentOnly);
  if (!plan?.questions.length) throw new Error('No remaining priority questions.');
  if (plan.questions.length>MAX_SAVED_QUESTIONS) throw new Error('Choose recent questions only for this large project.');
  const exam:SavedExam={format:'medexam-exam',version:1,examId:PRIORITY_ID,title:PRIORITY_TITLE,
    instructions:'',durationMinutes:plan.questions.length*2,questions:plan.questions};
  const fresh:ActiveExamState={...emptyExam(),selectedSectionIds:a.selectedSectionIds};
  return beginProjectExam({...p,archivedExams:archived,activeExam:fresh},exam,now,true);
}
