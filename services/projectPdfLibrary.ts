import {supabase} from '../lib/supabase';
import {appendPart, validIndex, verifyDocument, type PdfLibrary} from './pdfReferences';

// This separate, read-only store is protected by project-owner RLS. No PDF
// data is attached to an exam, a shared project, or an AI prompt.
export async function projectPdfLibrary(projectId:string, signal:AbortSignal):Promise<PdfLibrary|null>{
  const {data,error}=await supabase.from('review_pdf_libraries')
    .select('manifest').eq('project_id',projectId).abortSignal(signal).maybeSingle();
  if(error)throw error;
  if(!data)return null;
  if(!validIndex(data.manifest))throw new Error('Invalid PDF index.');
  let recent:{sha:string;bytes:Uint8Array}|undefined;
  let partial:{sha:string;bytes:Uint8Array;offset:number;part:number}|undefined;
  return {index:data.manifest,async load(doc,abort,progress){
    if(recent?.sha===doc.sha256)return recent.bytes;
    const transfer=partial?.sha===doc.sha256 ? partial :
      {sha:doc.sha256,bytes:new Uint8Array(doc.bytes),offset:0,part:0};
    const {bytes}=transfer;
    partial=transfer;
    progress(transfer.offset);
    while(transfer.offset<bytes.length){
      abort.throwIfAborted();
      const result=await supabase.from('review_pdf_parts').select('part,payload')
        .eq('project_id',projectId).eq('sha256',doc.sha256)
        .order('part').range(transfer.part,transfer.part+4).abortSignal(abort);
      abort.throwIfAborted();
      if(result.error || !result.data?.length)throw new Error('Incomplete PDF.');
      for(const row of result.data){
        transfer.offset=appendPart(bytes,transfer.offset,transfer.part,row);
        transfer.part++;
      }
      progress(transfer.offset);
    }
    // Retry resumes interrupted downloads, but a failed checksum starts afresh.
    if(partial===transfer)partial=undefined;
    await verifyDocument(doc,bytes);
    abort.throwIfAborted();
    // Reopening a nearby question should not re-download the whole document.
    // The cache is released with this project or on sign out.
    recent={sha:doc.sha256,bytes};
    return bytes;
  }};
}
