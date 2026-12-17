import type { ExamQuestion, Project } from '../types';
// Optional, readable blocks inside explanation. Older clients, exports and print
// still get the full teaching text. An unfamiliar format falls back to plain text.
export const letters = ['A', 'B', 'C', 'D'] as const;
const sheetHeading = '\n\nTopic cheat sheet\n\n';

export function parseLesson(text = '') {
  const [body, sheet] = text.replace(/\r\n/g, '\n').split(sheetHeading);
  const blocks = body.trim().split(/\n\n+/);
  if (blocks.length !== 9) return null;
  const headings = ['Key clue\n', 'Why it fits\n', ...letters.map(k => k+'. '),
    'What would change the answer?\n', 'Remember\n', 'Sources\n'];
  if (!blocks.every((b,i) => b.startsWith(headings[i]) && b.slice(headings[i].length).trim())) return null;
  const values = blocks.map((b,i) => b.slice(headings[i].length).trim());
  const title = values[0].startsWith('Case: ') ? values[0].slice(6) : undefined;
  return { title, clue: values[0], why: values[1], reasons: values.slice(2,6), flip: values[6],
    takeaway: values[7], sources: values[8], sheet };
}

export function parseSheet(text: string) {
  const [summary, walk] = text.split('\n\nWorked example\n\n');

  const sections = summary.split('\n\n').map(part => part.split('\n'));
  if (!walk && !sections.every(([, ...lines]) => lines.every(line => /^[•-] .+/.test(line)))) return null;
  const [sequence, scale] = (walk || '').split('\n\nCompare\n');
  const steps = sequence ? sequence.split('\n\n').map(part => part.split('\n')) : [];
  if ([...sections,...steps].some(([title,...lines]) => !title || !lines.length)) return null;
  const parseBars = (block:string) => {
    const values = block.split('\n').map(line => {
      const m = /^(.+?) (\d+(?:\.\d+)?) (\S+)$/.exec(line);
      return m ? { label:m[1], value:Number(m[2]), unit:m[3] } : null;
    });
    const [a,b] = values;
    if (values.length !== 2 || !a || !b || a.unit !== b.unit ||
        !Number.isFinite(a.value+b.value) || b.value<=0) return null;
    return [a,b];
  };
  const pairs = scale?.split('\nFinal step\n').map(parseBars);
  if (pairs && (pairs.length > 2 || pairs.some(pair=>!pair) ||
      pairs[0]?.[0].unit !== (pairs[1] || pairs[0])?.[0].unit)) return null;
  return {sections,steps,bars:pairs?.[0],finalBars:pairs?.[1]};
}

// Completed attempts are immutable. Show corrected teaching only for an
// unambiguous match to the exact question, answer choices and key reviewed.
export function reviewView(project: Pick<Project,'activeExam'|'examHistory'|'savedExams'>) {
  const byId = new Map<string, ExamQuestion | null>();
  for (const exam of project.savedExams || []) {
    if (exam.retired) continue;
    for (const q of exam.questions) {
      const id = q.metadata.itemId;
      if (id) byId.set(id,byId.has(id) || (exam.contentRevision || 1) <= 1 ? null : q);
    }
  }
  function revise(q: ExamQuestion) {
    const latest = byId.get(q.metadata.itemId || '');
    if (!latest || !latest.explanation || latest.explanation === q.explanation ||
        latest.vignette !== q.vignette || latest.leadIn !== q.leadIn ||
        latest.correctAnswer !== q.correctAnswer || latest.figureSha256!==q.figureSha256 || latest.requiredEntries!==q.requiredEntries || latest.responseType!==q.responseType || JSON.stringify(latest.alternatives)!==JSON.stringify(q.alternatives) || Object.keys(latest.options).length!==Object.keys(q.options).length || Object.keys(latest.options).some(k => latest.options[k] !== q.options[k])) return q;
    return {...q, explanation:latest.explanation, metadata:{...q.metadata, sources:latest.metadata.sources ?? q.metadata.sources}};
  }
  function display<T extends {questions: ExamQuestion[]}>(attempt:T): T {
    const questions = attempt.questions.map(revise);
    return questions.some((q,i)=>q !== attempt.questions[i]) ? {...attempt,questions} : attempt;
  }
  return {
    activeExam:project.activeExam.status === 'completed' ? display(project.activeExam) : project.activeExam,
    examHistory:project.examHistory.map(display),
  };
}
