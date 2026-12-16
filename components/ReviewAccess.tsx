import React, { createContext, useState } from 'react';
import type { ExamQuestion, UploadedFile } from '../types';
import type { TutorScope } from '../services/tutorSession';

type Access = {
  tutorScope?: TutorScope;
  enabled: boolean;
  disabled: boolean;
  enable: () => void;
  files: (q: ExamQuestion) => UploadedFile[];
  attach: (text: string) => Promise<void>;
  materials: () => void;
};
export const ReviewAccess = createContext<Access|null>(null);

export function ReviewSetup({access, sources, count, close}:{
  access: Access; sources: boolean; count: number; close: () => void;
}) {
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  async function attach(file:File) {
    setError('');setBusy(true);
    try {
      if(file.size>5_000_000) throw new Error('Choose a text source pack under 5 MB.');
      await access.attach(await file.text());
    } catch(e) {
      setError(e instanceof SyntaxError ? 'Choose a MedExam source pack in JSON format.' : (e as Error).message);
    } finally {setBusy(false);}
  }
  return <div className="basis-full w-full rounded-lg border border-slate-200 bg-white p-4 space-y-3 text-sm text-slate-700 print:hidden">
    <div className="flex justify-between gap-2">
      <strong>{sources ? 'Check the study material' : 'Ask the AI Tutor'}</strong>
      <button type="button" className="text-blue-800 underline" onClick={close}>Close</button>
    </div>
    {!count && sources && <>
      <p>This question has no matching study files. You can open the cited references under Sources &amp; objectives now.</p>
      <p>To search the text, select a MedExam source pack to save to this account project, or add documents through Materials. This leaves your exams and answers intact.</p>
      <input aria-label="Attach source pack to this project" type="file" accept=".json,application/json" className="block w-full max-w-full" disabled={busy || access.disabled}
        onChange={event=>{const file=event.target.files?.[0];event.target.value='';if(file)void attach(file);}}/>
      <button className="text-blue-800 underline" type="button" onClick={access.materials}>Manage materials</button>
    </>}
    {count>0 && <p role="status">{count} matching study {count===1?'file':'files'} available. Use Find supporting passages to search them.</p>}
    {!count && !sources && <p>The tutor can explain this question. It cannot verify course wording until you attach study files.</p>}
    {error && <p role="alert" className="text-red-700">{error}</p>}
    {!access.enabled && <>
      <p>Gemini is off. When you ask or check sources, the question, relevant study text and your message go to Gemini. Enabling it also allows this project’s generator. You can switch it off in AI settings.</p>
      <button type="button" className="action-primary" disabled={busy||access.disabled} onClick={access.enable}>Enable Gemini for this project</button>
    </>}
  </div>;
}
