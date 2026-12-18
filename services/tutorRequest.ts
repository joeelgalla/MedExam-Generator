import type { TutorReply } from '../types.ts';
import { readAIResponse, tutorReply } from './aiResponse.ts';

export type TutorRequest = {id: string; signal: AbortSignal};
type Post = {authorization: string; body: string};
const missing = 'This tab lost contact with the original reply. Nothing was resent.';

// Use a dedicated worker only for an explicit send. Unsupported browsers still
// have tab-local draft recovery and can make an ordinary request.
async function mailbox(create: boolean): Promise<ServiceWorker | null> {
  if (typeof navigator === 'undefined' || !navigator.serviceWorker) return null;
  const scope = '/tutor/';
  const ready = async () => {
    const registration = create
      ? await navigator.serviceWorker.register(scope+'replies.js', {scope})
      : await navigator.serviceWorker.getRegistration(scope);
    const worker = registration?.active ?? registration?.waiting ?? registration?.installing;
    if (!worker || worker.scriptURL !== new URL(scope+'replies.js', location.origin).href) return null;
    if (worker.state !== 'activated') {
      await new Promise<void>(resolve => {
        const check = () => {
          if (worker.state === 'activated' || worker.state === 'redundant') {
            worker.removeEventListener('statechange', check);
            resolve();
          }
        };
        worker.addEventListener('statechange', check);
        check();
      });
    }
    return worker.state === 'activated' ? worker : null;
  };
  return Promise.race([ready().catch(()=>null), new Promise<null>(resolve=>setTimeout(()=>resolve(null),1800))]);
}

function exchange(worker: ServiceWorker, {id,signal}: TutorRequest, post?: Post): Promise<Response> {
  return new Promise((resolve, reject) => {
    const {port1,port2} = new MessageChannel();
    const cleanup = () => {
      signal.removeEventListener('abort', cancel);
      port1.close();
      try {worker.postMessage({action:'forget',id});} catch { /* Worker has exited. */ }
    };
    const cancel = () => { cleanup(); reject(new Error('Stopped waiting for this reply.')); };
    signal.addEventListener('abort', cancel, {once:true});
    port1.onmessage = ({data}) => {
      cleanup();
      if (data?.missing) reject(new Error(missing));
      else if (data?.timeout) reject(new Error('The tutor timed out. Your question is saved in this tab. Nothing was resent.'));
      else if (data?.failed || typeof data?.text!=='string') reject(new Error('The connection to the tutor was interrupted.'));
      else {
        try { resolve(new Response(data.text || null, {status:data.status})); }
        catch { reject(new Error('The tutor returned an unreadable response.')); }
      }
    };
    port1.onmessageerror = () => {cleanup(); reject(new Error(missing));};
    try {
      worker.postMessage({action:post?'send':'resume',id,...post}, [port2]);
    } catch (error) { cleanup(); reject(error); }
  });
}

export async function requestTutorReply(request: TutorRequest, post?: Post): Promise<TutorReply> {
  // Some restricted profiles throw even when reading navigator.serviceWorker.
  const worker = await mailbox(!!post).catch(()=>null);
  if (request.signal.aborted) throw new Error('Stopped waiting for this reply.');
  let response: Response;
  if (worker) {
    response = await exchange(worker, request, post);
  } else {
    if (!post) throw new Error(missing);
    response = await fetch('/api/chat', {
      method:'POST', headers:{'Content-Type':'application/json', Authorization:post.authorization},
      body:post.body, signal:request.signal,
    });
  }
  const data = await readAIResponse(response);
  if (!response.ok) throw new Error(data.error || 'Unable to send message.');
  return tutorReply(data, []);
}
