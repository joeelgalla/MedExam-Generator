import { deviceOriginals, originalScope } from './originalPack.ts';

import {progressChange,alreadySynced} from './progressSync.ts';
import { Project } from '../types';
import { supabase } from '../lib/supabase';
import { mergeProjectCopies } from './projectMerge';
import { cacheProject, cachedProjects, removeCachedProject } from './localProjects';

// --- PROJECT METHODS (Supabase PostgreSQL) ---

// Postgres JSONB rejects NUL (\u0000); strip before save.
const stripNulls = <T>(value: T): T =>
  JSON.parse(JSON.stringify(value).replace(/\\u0000/g, ''));

// Per-project queues serialize network saves so an older response cannot overwrite
// a newer answer. The device copy commits before any network write.
const queues = new Map<string, Promise<Project>>();
const newest = new Map<string,Project>();
const cloudBaselines = new Map<string, Project>();
const committedInputs = new WeakMap<Project,Project>();
export const saveProject = async (project: Project): Promise<Project> => {
  newest.set(project.id,project);
  const previous=queues.get(project.id) || Promise.resolve(project);
  const next=previous.catch(()=>{}).then(async()=>{
    await cacheProject(project);
    const newer=newest.get(project.id);
    // Only coalesce progress snapshots. Starts, switches, edits and submissions
    // must retain their ordering. An old promise never reports cloud success.
    if(newer && newer!==project && newer.lastModified>project.lastModified && progressChange(newer,project))
      return {...project,syncPending:true};
    if(project.storageMode==='local') return project;
    const {data:{session}}=await supabase.auth.getSession();
    if(!session?.user || project.userId!==session.user.id) throw new Error('Saved on this device; sign in to the project owner account to sync.');
    const baseline=cloudBaselines.get(project.id);
    const delta=progressChange(project,baseline,baseline && committedInputs.get(baseline));
    if(delta && baseline && typeof supabase.rpc==='function' && JSON.stringify(delta).length<60000){
      const stamp=new Date(Math.max(Date.now(),Date.parse(project.lastModified)+1,Date.parse(baseline.lastModified)+1)).toISOString();
      const result=await supabase.rpc('save_exam_progress',{
        project_key:project.id,expected_stamp:baseline.lastModified,next_stamp:stamp,
        attempt_key:project.activeExam.attemptId,progress:stripNulls(delta)
      });
      if(result.data===true && !result.error){
        const saved={...project,lastModified:stamp,cloudSyncedAt:stamp,syncPending:false,syncNotice:undefined};
        cloudBaselines.set(project.id,saved);
        committedInputs.set(saved,project);
        await cacheProject(saved,project.lastModified);
        return saved;
      }
      // A version conflict requires the normal merge below. An unavailable
      // database must not trigger another multi-megabyte request.
      if(result.error && !['PGRST202','42883'].includes(result.error.code))
        throw new Error('Saved on this device. Cloud sync is delayed. Retry save to sync.');
    }
    const updatedProject=stripNulls(project);
    for(let retry=0;retry<4;retry++) {
      const {data:remote,error:readError}=await supabase.from('projects').select('data,last_modified').eq('id',project.id).maybeSingle();
      if(!remote && project.cloudSyncedAt && !readError)throw new Error("The project is missing from the account. Your progress is saved on this device.");
      if(readError)throw new Error('Saved on this device; could not check the latest cloud copy. Retry sync.');
      const merged=remote?mergeProjectCopies(updatedProject,remote.data,baseline?.cloudSyncedAt===project.cloudSyncedAt?baseline:undefined):updatedProject;
      const syncedAt=new Date(Math.max(Date.now(),Date.parse(merged.lastModified)+1)).toISOString();
      const saved={...merged,lastModified:syncedAt,cloudSyncedAt:syncedAt,syncPending:false,syncNotice:undefined};
      const row={id:saved.id,user_id:session.user.id,data:saved,last_modified:saved.lastModified};
      if(!remote) {
        const {error}=await supabase.from('projects').insert(row);
        if(error?.code==='23505')continue;
        if(error)throw new Error('Saved on this device, but cloud sync failed. Retry or download a backup.');
      } else {
        // Compare-and-swap in the existing column: concurrent saves cannot drop
        // an attempt between the read and write. No schema migration required.
        const {data,error}=await supabase.from('projects').update(row).eq('id',saved.id).eq('last_modified',remote.last_modified).select('id');
        if(error)throw new Error('Saved on this device, but cloud sync failed. Retry or download a backup.');
        if(!data?.length)continue;
      }
      cloudBaselines.set(saved.id,saved);
      committedInputs.set(saved,project);
      await cacheProject(saved,project.lastModified);return saved;
    }
    throw new Error('Another device is updating this project. Your device copy is saved; retry sync shortly.');
  });
  queues.set(project.id,next);
  try {return await next;} finally {if(queues.get(project.id)===next){queues.delete(project.id);newest.delete(project.id);}}
};

export const getAllProjects = async (_userId?: string,onlyId?:string,acceptLoad:()=>boolean=()=>true,targetAttempt?:string): Promise<Project[]> => {
  try {
    // Never pull every bank and attachment just to open one bookmarked exam.
    const cached=(await cachedProjects(_userId).catch(()=>[])).filter(p=>!onlyId||p.id===onlyId);
    const data: {data:Project}[]=[];
    const list=supabase.from('projects').select('id,last_modified');
    // An attempt-specific link must not briefly present an older cached exam.
    // Fetch only its owner-scoped project, with no separate header round trip.
    const direct=onlyId && targetAttempt && !cached.some(p=>p.activeExam.attemptId===targetAttempt);
    const headers=direct
      ? await supabase.from('projects').select('id,last_modified,data').eq('id',onlyId).abortSignal(AbortSignal.timeout(20000))
      : onlyId ? await list.eq('id',onlyId) : await list.order('last_modified',{ascending:false});
    if(headers.error)throw headers.error;
    if(direct && headers.data?.length!==1)throw new Error('Project unavailable');
    for(const h of (headers.data||[]) as {id:string;last_modified:string;data?:Project}[]){
      // Older transports and test doubles may already have returned data.
      if(h.data){if(!onlyId||h.data.id===onlyId)data.push({data:h.data});continue;}
      const local=cached.find(p=>p.id===h.id);
      if(local && alreadySynced(local,h.last_modified)){data.push({data:local});continue;}
      const row=await supabase.from('projects').select('data').eq('id',h.id).single();
      if(row.error||!row.data?.data){
        if(onlyId)throw row.error||new Error('Project unavailable');
        if(local){data.push({data:{...local,syncPending:true,syncNotice:'Using the device copy while the cloud is unavailable.'}});continue;}
        throw row.error||new Error('Project unavailable');
      }
      data.push(row.data);
    }
    if(!acceptLoad())return [];
    const merged=new Map((data || []).map(row=>[row.data.id,{...row.data,storageMode:'cloud'} as Project]));
    for(const local of cached) {
      const remote=merged.get(local.id);
      if(remote && (remote.syncNotice || alreadySynced(local,remote.lastModified))) continue;
      if(!remote && !local.cloudSyncedAt){merged.set(local.id,{...local,syncPending:true});continue;}
      try {
        if(!remote)throw new Error('The cloud project was removed.');
        merged.set(local.id,{...mergeProjectCopies(local,remote),syncPending:local.lastModified>remote.lastModified || (local.activeExam.attemptId===remote.activeExam.attemptId && (local.activeExam.step?.checked||0)>(remote.activeExam.step?.checked||0))});
      } catch {
        // A conflict in one project must not hide every other cloud project.
        // Preserve an independently recoverable device copy before selecting cloud.
        const recovery:Project={...local,id:`${local.id}-recovery-${Date.parse(local.lastModified)}`,name:`${local.name} — device recovery`,storageMode:'local',userId:'local',allowOnlineAI:false,syncPending:false,syncNotice:undefined};
        try {
          await cacheProject(recovery);
          await removeCachedProject(local);
          if(remote)await cacheProject(remote);
        } catch {
          merged.set(local.id,{...local,syncPending:false,syncNotice:'A sync conflict could not be archived because device storage failed. Download a private backup before editing this project, then reload. Other cloud projects remain available.'});
          continue;
        }
        if(remote)merged.set(local.id,{...remote,syncPending:false,syncNotice:'A conflicting device copy was preserved in On this device as a device recovery project. This is the cloud copy.'});
        else merged.set(recovery.id,{...recovery,syncNotice:'The cloud project was removed. This recovered copy stays on this device.'});
      }
    }
    for(const row of data || []) {
      if(!acceptLoad())break;
      const local=cached.find(p=>p.id===row.data.id);
      // A background fetch is not a baseline until the reader adopts it.
      if(!row.data.syncNotice && !row.data.syncPending && (!local || alreadySynced(local,row.data.lastModified)))
        cloudBaselines.set(row.data.id,row.data);
      else cloudBaselines.delete(row.data.id);
    }
    return [...merged.values()];
  } catch (error) {
    throw new Error('Could not load cloud projects. Device recovery copies remain available.');
  }
};

export const getProject = async (id: string): Promise<Project | null> => {
  try {
    const { data, error } = await supabase
      .from('projects')
      .select('data')
      .eq('id', id)
      .single();

    if (error) throw error;
    return data?.data as Project || null;
  } catch (error) {
    console.error(`Failed to load project ${id}:`, error);
    return null;
  }
};

export const deleteProject = async (project: Project): Promise<void> => {
  const forgetOriginals=()=>deviceOriginals(originalScope(project.storageMode==='local'?'local':project.userId,project.id),null).catch(()=>{});
  if(project.storageMode==='local') {await removeCachedProject(project);await forgetOriginals();return;}
  const id=project.id;
  try {
    const { error } = await supabase
      .from('projects')
      .delete()
      .eq('id', id);

    if (error) throw error;
    await removeCachedProject(project);
    await forgetOriginals();
  } catch (error) {
    throw error;
  }
};
