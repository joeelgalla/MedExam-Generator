import type { Project, UploadedFile } from '../types';

// Accept text and routing only. Never deserialize a project, questions, URLs
// or AI preferences from a source pack. Preserve the user's existing files.
export function attachReviewSources(project: Project, text: string): Project {
  const pack = JSON.parse(text);
  if (pack?.format !== 'medexam-review-sources' || pack.version !== 1 ||
      !Array.isArray(pack.sections) || !pack.sections.length || text.length > 4_000_000) {
    throw new Error('Choose a MedExam review source pack. Use Materials for individual documents.');
  }
  const bySection = new Map<string, UploadedFile[]>();
  const ids = new Set([...project.learningObjectivesFiles, ...project.blueprint.flatMap(b=>b.files)].map(f=>f.id));
  let added=0;
  for (const section of pack.sections) {
    if (!section || !project.blueprint.some(b=>b.id===section.id) || !Array.isArray(section.files) || bySection.has(section.id)) {
      throw new Error('These sources do not match the sections in this project.');
    }
    const files: UploadedFile[] = [];
    for (const f of section.files) {
      if (f?.type !== 'txt' || typeof f.id !== 'string' || !/^[\w.-]{1,120}$/.test(f.id) ||
          typeof f.name !== 'string' || !f.name.trim() || f.name.length>300 ||
          typeof f.content !== 'string' || !f.content.trim() || f.content.includes('\0') ||
          !Array.isArray(f.topicIds) || !f.topicIds.length ||
          f.topicIds.some((id:unknown)=>typeof id!=='string'|| !Object.hasOwn(project.registry?.topics || {},id))) {
        throw new Error('A file or topic in this pack is invalid for this project. No sources were added.');
      }
      if(ids.has(f.id))continue;
      files.push({id:f.id,name:f.name,type:'txt',topicIds:f.topicIds,content:f.content,size:new TextEncoder().encode(f.content).length});
      ids.add(f.id);
      if (++added > 1000) throw new Error('Choose a smaller source pack.');
    }
    bySection.set(section.id,files);
  }
  if(!added) throw new Error('No new sources in this pack.');
  return {...project,blueprint:project.blueprint.map(s=>({...s,files:[...s.files,...bySection.get(s.id)||[]]}))};
}
