import type { ExamQuestion } from '../types.ts';

type Question = Pick<ExamQuestion,'responseType'|'options'|'correctAnswer'|'alternatives'|'requiredEntries'>;
type Response = string | null | undefined;

export function optionKeys(q:Question) {
  return q.responseType === 'text' ? [] : q.responseType === 'multiple'
    ? Object.keys(q.options).sort() : ['A','B','C','D'];
}

export function validResponse(q:Question, value:unknown): value is string {
  if(typeof value !== 'string' || !value.trim() || value.includes('\0')) return false;
  if(q.responseType==='text') return value.length<=500;
  if(q.responseType==='multiple') return value===optionKeys(q).filter(k=>value.includes(k)).join('');
  return ['A','B','C','D'].includes(value);
}

export function pick(q:Question, previous:Response, option:string) {
  if(q.responseType!=='multiple') return option;
  return optionKeys(q).filter(k=>!!previous?.includes(k)!==(k===option)).join('');
}

export function checked(q:Question, answer:Response, option:string) {
  return q.responseType==='multiple' ? !!answer?.includes(option) : answer===option;
}

const normalized=(s:string)=>s.normalize('NFKC').toLowerCase().trim().replace(/\s+/g,' ').replace(/\.$/,'');
export function correct(q:Question, answer:Response) {
  if(!answer?.trim()) return false;
  if(q.responseType!=='text') return answer===q.correctAnswer;
  const accepted = new Set([q.correctAnswer, ...(q.alternatives || [])].map(normalized));
  if (!q.requiredEntries) return accepted.has(normalized(answer));
  const entries = answer.split(/[,;\n]+|\s+and\s+/i).map(normalized).filter(Boolean);
  return entries.length === q.requiredEntries && new Set(entries).size === entries.length && entries.every(entry=>accepted.has(entry));
}
export function keyLabel(q:Question) {
  if(q.responseType==='text') return [q.correctAnswer,...q.alternatives||[]].join(' / ');
  return q.responseType==='multiple' ? [...q.correctAnswer].join(', ') : q.correctAnswer;
}
export function answerLabel(q:Question, value:Response) {
  if(!value) return '—';
  if(q.responseType==='text')return value;
  return [...value].map(k=>k+'. '+q.options[k]).join(' · ');
}
