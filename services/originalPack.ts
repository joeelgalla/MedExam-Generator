import type {SavedExam} from '../types.ts';

export type OriginalPassage = {source:string; text:string; alsoFor?:string[]};
export type OriginalEntry = {originals:OriginalPassage[]; note:string};
export type OriginalPack = Map<string,OriginalEntry>;
export const maxOriginalBytes=4_000_000;
export const originalScope=(user:string,project:string)=>JSON.stringify([user,project]);

// Match the immutable bank IDs, never the display number of a shuffled attempt.
export function originalItems(banks:SavedExam[]=[]){
  return new Set(banks.filter(bank=>!bank.retired).flatMap(bank=>bank.questions.flatMap(q=>
    q.personalSource && q.metadata.itemId && bank.studyPriority?.[q.metadata.itemId] ? [q.metadata.itemId]:[])));
}

export function parseOriginalPack(text:string,items:ReadonlySet<string>):OriginalPack{
  const invalid=new Error('Choose the original wording file for this project.');
  if(text.length>maxOriginalBytes)throw invalid;
  let file;
  try{file=JSON.parse(text);}catch{throw invalid;}
  if(file?.format!=='medexam-original-wording' || file.version!==1 ||
     !Array.isArray(file.entries) || !file.entries.length || file.entries.length>2000)throw invalid;
  const pack:OriginalPack=new Map();
  const line=(s:unknown,n:number)=>typeof s==='string' && s.trim().length>0 && s.length<=n;
  for(const row of file.entries){
    const id=row?.item_id;
    if(!items.has(id) || pack.has(id) || !Array.isArray(row.originals) || !row.originals.length ||
       row.originals.length>50 || typeof row.note!=='string' || row.note.length>2000)throw invalid;
    const originals=row.originals.map((p:OriginalPassage)=>{
      if(!line(p?.source,500) || !line(p.text,16000) ||
          (p.alsoFor!==undefined && (!Array.isArray(p.alsoFor) || p.alsoFor.length>100 ||
          p.alsoFor.some(key=>!items.has(key)))))throw invalid;
      return {source:p.source,text:p.text,...(p.alsoFor?{alsoFor:p.alsoFor}:{})};
    });
    pack.set(id,{originals,note:row.note});
  }
  return pack;
}

// An explicitly imported file belongs to this browser, account and project.
// Do not put it in Project, sync, backups, search, chat or ordinary shares.
export function deviceOriginals(scope:string,save?:OriginalPack|null):Promise<OriginalPack|undefined>{
  return new Promise((resolve,reject)=>{
    const db=indexedDB.open('medexam-original-wording-v1',1);
    db.onupgradeneeded=()=>db.result.createObjectStore('packs');
    db.onerror=()=>reject(db.error);
    db.onsuccess=()=>{
      const tx=db.result.transaction('packs',save===undefined?'readonly':'readwrite');
      const store=tx.objectStore('packs');
      const get=save===undefined?store.get(scope):undefined;
      if(save===null)store.delete(scope);
      else if(save)store.put(save,scope);
      tx.oncomplete=()=>resolve(get?.result);
      tx.onabort=()=>reject(tx.error);
      db.result.close();
    };
  });
}
