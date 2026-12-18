-- Apply to an existing MedExam schema. The caller retains normal project RLS.
-- A stale timestamp must go back to the full client-side conflict resolver.
create or replace function public.save_exam_progress(
  project_key uuid, expected_stamp timestamptz, next_stamp text,
  attempt_key text, progress jsonb
) returns boolean
language plpgsql security invoker set search_path = ''
as $$
declare
  old_data jsonb;
  exam jsonb;
  changed boolean;
begin
  if auth.uid() is null or expected_stamp is null or next_stamp is null
     or next_stamp::timestamptz <= expected_stamp or coalesce(attempt_key,'') = ''
     or jsonb_typeof(progress) is distinct from 'object'
     or progress - array['userAnswers','flaggedQuestions','step'] <> '{}'::jsonb
     or jsonb_typeof(progress->'userAnswers') is distinct from 'object'
     or jsonb_typeof(progress->'flaggedQuestions') is distinct from 'array'
     or octet_length(progress::text) > 262144 then
    return false;
  end if;
  select data into old_data from public.projects
    where id=project_key and user_id=auth.uid() and last_modified=expected_stamp
    for update;
  if not found then return false; end if;
  exam := old_data->'activeExam';
  if (exam->>'status') is distinct from 'active'
     or (exam->>'attemptId') is distinct from attempt_key
     or (exam ? 'step') <> (progress ? 'step') then return false; end if;
  if progress ? 'step' and (
     jsonb_typeof(progress->'step') is distinct from 'object'
     or coalesce((progress#>>'{step,checked}')::int,-1) < (exam#>>'{step,checked}')::int
     or (progress#>>'{step,checked}')::int > jsonb_array_length(exam->'questions')
     or coalesce((progress#>>'{step,at}')::int,-1) < 0
     or (progress#>>'{step,at}')::int > (progress#>>'{step,checked}')::int
     or (progress#>>'{step,at}')::int >= jsonb_array_length(exam->'questions')) then return false; end if;
  update public.projects set
    data=old_data || jsonb_build_object('activeExam',exam || progress,
      'lastModified',next_stamp,'cloudSyncedAt',next_stamp,'syncPending',false),
    last_modified=next_stamp::timestamptz
    where id=project_key and user_id=auth.uid() and last_modified=expected_stamp;
  changed := found;
  return changed;
end;
$$;
revoke all on function public.save_exam_progress(uuid,timestamptz,text,text,jsonb) from public, anon;
grant execute on function public.save_exam_progress(uuid,timestamptz,text,text,jsonb) to authenticated;
