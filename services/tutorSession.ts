import type { ChatMessage, ExamQuestion, ExamAttempt, TutorReply } from '../types.ts';
import {requestTutorReply, type TutorRequest} from './tutorRequest.ts';

export type TutorSender = (question: ExamQuestion, history: ChatMessage[], message: string, request: TutorRequest) => Promise<TutorReply>;
type Turn = ChatMessage & TutorReply;
type Pending = { id: string; text: string; started: number };
type State = {
  messages: Turn[];
  draft: string;
  open: boolean;
  pending?: Pending;
  failed?: string;
  error?: string;
  unsaved?: boolean;
};
export type TutorScope = {userId: string; projectId: string; attemptId?: string};
const prefix = 'medexam:tutor:v1:';
const empty = (): State => ({messages:[], draft:'', open:false});
const threads = new Map<string,TutorSession>();

export function tutorKey(scope: TutorScope | undefined, question: Pick<ExamQuestion,'id'|'metadata'>, attempt?: string) {
  const submission = attempt || scope?.attemptId;
  return scope?.userId && scope.projectId && submission
    ? prefix+JSON.stringify([scope.userId, scope.projectId, submission, question.id, question.metadata.itemId??''])
    : '';
}

// A review may have been opened from Progress or the full list, where the
// address alone does not identify the visible question. Save only its key.
const bookmark=prefix+'visible';
export function rememberVisibleTutor(key:string) {
  try { if (key && sessionStorage.getItem(key)) sessionStorage.setItem(bookmark,key); } catch {}
}
export function takeVisibleTutor(userId:string,projectId:string,history:ExamAttempt[]) {
  try {
    const key=sessionStorage.getItem(bookmark);
    sessionStorage.removeItem(bookmark);
    if (!key || !read(key).open) return;
    for (const attempt of history) {
      const index=attempt.questions.findIndex(q=>tutorKey({userId,projectId},q,attempt.id)===key);
      if (index>=0) return {attemptId:attempt.id,number:index+1,questionId:attempt.questions[index].id};
    }
  } catch { /* Normal review navigation remains available. */ }
}

function read(key: string): State {
  if (!key) return empty();
  try {
    const raw = sessionStorage.getItem(key);
    if (!raw) return empty();
    const s: State = JSON.parse(raw);
    if (typeof s.draft !== 'string' || !Array.isArray(s.messages) || s.messages.length%2 ||
        !s.messages.every((m,i)=>m?.role===(i%2?'assistant':'user') && typeof m.text==='string' &&
          (!m.model || typeof m.model==='string') && (!m.modelVersion || typeof m.modelVersion==='string')) ||
        (s.failed && typeof s.failed!=='string') || (s.error && typeof s.error!=='string') ||
        (s.pending && (!Number.isFinite(s.pending.started) || typeof s.pending.text!=='string' ||
          !/^[0-9a-f-]{36}$/.test(s.pending.id)))) return empty();
    return {...s,open:s.open===true};
  } catch { return {...empty(),unsaved:true}; }
}

// One store per submitted question, shared by Results and Progress. No project
// snapshots, exports, device backups or telemetry contain the conversation.
export class TutorSession {
  private key: string;
  private state: State;
  private listeners = new Set<()=>void>();
  private controller?: AbortController;
  private timer?: ReturnType<typeof setTimeout>;
  constructor(key: string) { this.key=key; this.state=read(key); }
  snapshot = () => this.state;
  subscribe = (fn:()=>void) => { this.listeners.add(fn); return ()=>{this.listeners.delete(fn);}; };

  private save(next: State) {
    const state = {...next, unsaved:false};
    const hasContent = state.draft || state.messages.length || state.pending || state.failed;
    try {
      if (this.key && hasContent) sessionStorage.setItem(this.key,JSON.stringify(state));
      else if (this.key) sessionStorage.removeItem(this.key);
      else state.unsaved=!!hasContent;
    } catch { state.unsaved=true; }
    this.state=state;
    this.listeners.forEach(fn=>fn());
  }
  toggle(open: boolean) { this.save({...this.state,open}); }
  edit(draft: string) {
    const s=this.state;
    // If a new draft was typed while waiting, keep the earlier failed question separately.
    this.save({...s,draft,...(s.failed===s.draft ? {error:undefined,failed:undefined} : {})});
  }
  clear() {
    const controller=this.controller;
    this.controller=undefined;
    clearTimeout(this.timer);
    controller?.abort();
    this.save(empty());
  }
  stop(message='Stopped waiting. The original request may still finish on the server.') {
    const s=this.state;
    if (!s.pending) return;
    const controller=this.controller;
    this.controller=undefined;
    clearTimeout(this.timer);
    controller?.abort();
    this.save({...s,pending:undefined,error:message,failed:s.pending.text,draft:s.draft || s.pending.text});
  }
  send(text: string, run: (req:TutorRequest)=>Promise<TutorReply>) {
    if (this.state.pending || !text.trim()) return;
    const s=this.state;
    const pending={text:text.trim(),started:Date.now(),id:crypto.randomUUID()};
    // Flush before authentication or the first network await, including on mobile.
    this.save({...s,open:true,pending,draft:s.draft.trim()===pending.text?'':s.draft,failed:undefined,error:undefined});
    this.follow(pending,run);
  }
  resume() {
    if (this.state.pending && !this.controller) this.follow(this.state.pending,requestTutorReply);
  }
  private async follow(pending: Pending, run:(req:TutorRequest)=>Promise<TutorReply>) {
    const remaining=Math.min(120000,120000-(Date.now()-pending.started));
    const timeout=()=>this.stop('The tutor took too long. Nothing was resent.');
    if (remaining<=0) { timeout(); return; }
    const controller=this.controller=new AbortController();
    this.timer=setTimeout(timeout,remaining);
    try {
      const reply=await run({id:pending.id,signal:controller.signal});
      if (controller.signal.aborted) return;
      const {text, model, modelVersion}=reply;
      this.save({...this.state,pending:undefined,messages:[...this.state.messages,
        {role:'user',text:pending.text},{role:'assistant',text,model,modelVersion}]});
    } catch (error) {
      if (!controller.signal.aborted) this.stop(error instanceof Error ? error.message : 'Unable to reach the tutor.');
    } finally {
      if (this.controller===controller) {
        clearTimeout(this.timer);
        this.controller=undefined;
      }
    }
  }
}

export function tutorSession(key:string) {
  if (!key) return new TutorSession('');
  if (!threads.has(key)) threads.set(key,new TutorSession(key));
  return threads.get(key)!;
}

export function clearTutorSessions() {
  for (const thread of threads.values()) thread.clear();
  threads.clear();
  try {
    for (let i=sessionStorage.length-1;i>=0;i--) {
      const key=sessionStorage.key(i);
      if (key?.startsWith(prefix)) sessionStorage.removeItem(key);
    }
  } catch { /* Storage may be blocked. */ }
}
