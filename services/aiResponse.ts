import type {TutorReply} from '../types.ts';

// A model-supplied number is only meaningful in the request's original file order.
// Resolve that index before the UI sorts the reading list by citation.
export function tutorReply(input:unknown, files:{id:string;name:string}[]):TutorReply{
  const data=input as Omit<TutorReply,'evidence'> & {evidence?:unknown};
  if(typeof data?.text!=='string'||!data.text.trim())throw new Error('The tutor returned an empty response. Please try again.');
  if(/^Error:/i.test(data.text))throw new Error(data.text.replace(/^Error:\s*/i,''));
  const evidence=Array.isArray(data.evidence) ? data.evidence.slice(0,5).flatMap(row=>{
    const item=row as {fileId:number;quote:string};
    if(!Number.isInteger(item?.fileId) || !files[item.fileId] || typeof item.quote!=='string' || !item.quote.trim())return [];
    return [{fileId:files[item.fileId].id,fileName:files[item.fileId].name,quote:item.quote}];
  }) : undefined;
  const modelId=(value:unknown)=>typeof value==='string' && /^[\w./:-]{1,140}$/.test(value)?value:undefined;
  const finding=['supported','partial','conflicting','not_found'].find(f=>f===data.finding) as TutorReply['finding'];
  const analysis=typeof data.analysis==='string'?data.analysis:undefined;
  return {text:data.text, model:modelId(data.model), modelVersion:modelId(data.modelVersion), evidence,analysis,finding};
}

// Hosting failures can return plain text or HTML before an API handler runs.
// Keep those failures actionable without exposing a JSON parser error to learners.
export async function readAIResponse(response: Response): Promise<any> {
  const body = await response.text();
  try {
    const data = JSON.parse(body);
    if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('Invalid response');
    return data;
  } catch {
    const message = response.ok
      ? 'The AI service returned an unreadable response. Your existing exams are unchanged. Try again later.'
      : `The AI service could not complete the request (HTTP ${response.status}). Your existing exams are unchanged. Try again later.`;
    throw Object.assign(new Error(message), { status: response.status, code: 'invalid_response' });
  }
}
