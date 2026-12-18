import type { Project } from '../types.ts';
import {caseOrder} from './answerFeedback.ts';

// Immutable React updates normally share the banks by reference. A reload
// produces equal objects with different key order, so compare those as well.
function equal(a: unknown,b: unknown): boolean {
  if(a===b)return true;
  if(!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b))return false;
  const l=a as Record<string,unknown>, r=b as Record<string,unknown>;
  return Object.keys(l).every(k=>equal(l[k],r[k])) && Object.keys(r).every(k=>k in l||r[k]===undefined);
}
function stable(p:Project) {
  const {activeExam,lastModified,cloudSyncedAt,syncPending,syncNotice,storageMode,...project}=p;
  const {userAnswers,flaggedQuestions,step,...exam}=activeExam;
  return {project:{archivedExams:[],voidedAttemptIds:[],...project},exam};
}

// A save may complete after the next local click. Only carry its timestamp
// forward when it committed exactly the snapshot this tab sent. In particular,
// merged answers or flags from another device must never become implicit clears.
function followsOwnWrite(p:Project,base:Project,input:Project) {
  return p.cloudSyncedAt===input.cloudSyncedAt && p.lastModified>input.lastModified &&
    p.activeExam.questions===input.activeExam.questions &&
    equal(input.activeExam,base.activeExam) && equal(stable(input),stable(base));
}

export function progressChange(p:Project,base?:Project,committedInput?:Project) {
  if(!base || !base.lastModified || p.id!==base.id || p.userId!==base.userId ||
    p.storageMode==='local'||p.activeExam.status!=='active'||!p.activeExam.attemptId ||
    p.activeExam.attemptId!==base.activeExam.attemptId || p.syncNotice || !equal(stable(p),stable(base)))return null;
  const {userAnswers,flaggedQuestions,step}=p.activeExam;
  const prev=base.activeExam;
  if(!!step!==!!prev.step)return null;
  if(prev.step && step){
    if(step.checked<prev.step.checked)return null;
    for(const ix of caseOrder(prev.questions).slice(0,prev.step.checked)){
      const id=prev.questions[ix].id;
      if(userAnswers[id]!==prev.userAnswers[id])return null;
    }
  }
  if (p.cloudSyncedAt!==base.cloudSyncedAt && (!committedInput || !followsOwnWrite(p,base,committedInput))) return null;
  return {userAnswers,flaggedQuestions,...(step?{step}:{})};
}
export function alreadySynced(p:Project,remoteStamp:string){
  return !p.syncPending && !p.syncNotice && !!p.cloudSyncedAt &&
    p.cloudSyncedAt===p.lastModified && Date.parse(p.cloudSyncedAt)===Date.parse(remoteStamp);
}
