import type { ActiveExamState, ExamQuestion } from '../types.ts';

// Keep bank order and IDs intact. A linked case can have its parts scattered
// across the paper, so build a separate display order for this attempt.
export function caseOrder(questions: ExamQuestion[]) {
  const groups = new Map<string | number, number[]>();
  questions.forEach((q, i) => {
    const id = q.metadata.caseId || i;
    const group = groups.get(id);
    if (group) group.push(i);
    else groups.set(id, [i]);
  });
  return Array.from(groups.values()).flat();
}

export function stepView(a: ActiveExamState) {
  if (!a.step || a.status !== 'active' || !a.questions.length) return null;
  const {at, checked} = a.step;
  const order = caseOrder(a.questions);
  const index = order[at];
  const question = a.questions[index];
  const shared = question.metadata.caseId;
  const same = (i: number) => shared && a.questions[order[i]]?.metadata.caseId === shared;
  let start = at, end = at;
  while (start > 0 && same(start - 1)) start--;
  while (end + 1 < order.length && same(end + 1)) end++;
  return {at, checked, index, question, start, end, locked: at < checked, reveal: end < checked,
    last: at + 1 === order.length, count: order.length};
}

export function enterSteps(a: ActiveExamState): ActiveExamState {
  if (a.status !== 'active' || !a.questions.length || a.step) return a;
  return {...a, step: {at: 0, checked: 0}, startedAt: undefined, endsAt: undefined};
}

export type StepAction = 'check' | 'blank' | 'next' | 'back';
export function moveStep(a: ActiveExamState, action: StepAction): ActiveExamState {
  const s = stepView(a);
  if (!s) return a;
  let {at, checked} = s;
  if (action === 'check' || action === 'blank') {
    if (s.locked || !!a.userAnswers[s.question.id] !== (action === 'check')) return a;
    checked++;
    // No hints from a case's earlier explanations while later answers are editable.
    at = s.end === at ? s.start : at + 1;
  } else if (action === 'next' && s.locked && !s.last) at++;
  else if (action === 'back' && at > 0) at--;
  else return a;
  return {...a, step: {checked, at}};
}

export function validatedStep(raw: unknown, length: number) {
  if (raw === undefined) return undefined;
  const {at, checked} = (raw || {}) as NonNullable<ActiveExamState['step']>;
  if (!Number.isInteger(at) || !Number.isInteger(checked) || at < 0 || at >= length ||
      checked < at || checked > length) throw new Error('Invalid saved question position.');
  return {at, checked};
}

// Merging a background save from another tab must never unlock a seen answer.
export function mergeSteps(a: ActiveExamState, b: ActiveExamState, latest: ActiveExamState,
                           answers: ActiveExamState['userAnswers']) {
  if (!a.step && !b.step) return latest;
  const furthest = (a.step?.checked ?? -1) > (b.step?.checked ?? -1) ? a : b;
  const order = caseOrder(furthest.questions);
  for (const copy of [a,b]) {
    for (let i=0; i < (copy.step?.checked ?? 0); i++) {
      const id = copy.questions[order[i]].id;
      if (copy.userAnswers[id] !== answers[id])
        throw new Error('A device changed an already checked answer. Both copies have been kept.');
    }
  }
  const step = latest.step?.checked === furthest.step!.checked ? latest.step : furthest.step;
  return {...latest, step, startedAt: undefined, endsAt: undefined};
}

// A verbatim passage can contain several separate questions. Only warn if
// another question using that text is still ahead in this particular attempt.
export function pendingItems(exam?: ActiveExamState): Set<string> {
  const ids=new Set<string>();
  if (!exam?.step || exam.status!=='active') return ids;
  for (const i of caseOrder(exam.questions).slice(exam.step.checked)) {
    const id=exam.questions[i].metadata.itemId;
    if (id) ids.add(id);
  }
  return ids;
}
