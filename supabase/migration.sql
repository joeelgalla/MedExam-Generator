-- MedExam Generator: Database Migration
-- Run this in Supabase SQL Editor (Dashboard > SQL Editor > New Query)

-- Projects table: stores all project data as JSONB
CREATE TABLE IF NOT EXISTS projects (
  id UUID PRIMARY KEY,
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  data JSONB NOT NULL DEFAULT '{}',
  last_modified TIMESTAMPTZ DEFAULT NOW()
);

-- Enable Row Level Security so users can only access their own data
ALTER TABLE projects ENABLE ROW LEVEL SECURITY;

-- RLS Policies
CREATE POLICY "Users can view own projects" ON projects
  FOR SELECT USING (auth.uid() = user_id);

CREATE POLICY "Users can insert own projects" ON projects
  FOR INSERT WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own projects" ON projects
  FOR UPDATE USING (auth.uid() = user_id);

CREATE POLICY "Users can delete own projects" ON projects
  FOR DELETE USING (auth.uid() = user_id);

-- Question reports: a learner marks a question for review, with an optional
-- comment. Kept outside the projects JSONB so reports never enter the sync merge.
CREATE TABLE IF NOT EXISTS question_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL,
  item_id TEXT NOT NULL,
  exam_id TEXT,
  exam_title TEXT,
  attempt_id TEXT,
  question_id INTEGER,
  where_reported TEXT NOT NULL CHECK (where_reported IN ('exam', 'results', 'progress')),
  selected_option TEXT,
  comment TEXT NOT NULL DEFAULT '' CHECK (char_length(comment) <= 2000),
  question_snapshot JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'resolved', 'dismissed')),
  resolution_note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, project_id, item_id)
);

ALTER TABLE question_reports ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own question reports" ON question_reports
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "Users can add own question reports" ON question_reports
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own question reports" ON question_reports
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own question reports" ON question_reports
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

REVOKE ALL ON question_reports FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON question_reports TO authenticated;

-- Flag notes: a learner's private reason for flagging a question, per attempt.
-- Kept outside the projects JSONB so notes never enter the sync merge.
CREATE TABLE IF NOT EXISTS flag_notes (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL DEFAULT auth.uid() REFERENCES auth.users(id) ON DELETE CASCADE,
  project_id TEXT NOT NULL,
  attempt_id TEXT NOT NULL,
  question_id INTEGER NOT NULL,
  item_id TEXT,
  note TEXT NOT NULL CHECK (char_length(note) BETWEEN 1 AND 1000),
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (user_id, project_id, attempt_id, question_id)
);

ALTER TABLE flag_notes ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view own flag notes" ON flag_notes
  FOR SELECT TO authenticated USING (auth.uid() = user_id);

CREATE POLICY "Users can add own flag notes" ON flag_notes
  FOR INSERT TO authenticated WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can update own flag notes" ON flag_notes
  FOR UPDATE TO authenticated USING (auth.uid() = user_id) WITH CHECK (auth.uid() = user_id);

CREATE POLICY "Users can delete own flag notes" ON flag_notes
  FOR DELETE TO authenticated USING (auth.uid() = user_id);

REVOKE ALL ON flag_notes FROM anon;
GRANT SELECT, INSERT, UPDATE, DELETE ON flag_notes TO authenticated;

-- Complete PDFs are separate from synced study text, AI requests, exports and shares.
-- Provisioned by the project owner outside the client. Clients have read access only.
CREATE TABLE public.review_pdf_libraries (
  project_id uuid PRIMARY KEY REFERENCES public.projects(id) ON DELETE CASCADE,
  manifest jsonb NOT NULL CHECK (jsonb_typeof(manifest) = 'object')
);
CREATE TABLE public.review_pdf_parts (
  project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
  sha256 text NOT NULL CHECK (sha256 ~ '^[0-9a-f]{64}$'),
  part integer NOT NULL CHECK (part >= 0),
  payload text NOT NULL CHECK (octet_length(payload) BETWEEN 1 AND 900000),
  PRIMARY KEY (project_id, sha256, part)
);
ALTER TABLE public.review_pdf_libraries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.review_pdf_parts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.review_pdf_libraries, public.review_pdf_parts FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.review_pdf_libraries, public.review_pdf_parts TO authenticated;
CREATE POLICY "Read PDF directory for your own project" ON public.review_pdf_libraries
  FOR SELECT TO authenticated USING (
    project_id IN (SELECT id FROM public.projects WHERE user_id = (SELECT auth.uid()))
  );
CREATE POLICY "Read PDF data for your own project" ON public.review_pdf_parts
  FOR SELECT TO authenticated USING (
    project_id IN (SELECT id FROM public.projects WHERE user_id = (SELECT auth.uid()))
  );

-- Embedded exam figures live outside the project JSON, chat and exports.
create table public.question_figures (
  project_id uuid not null references public.projects(id) on delete cascade,
  sha256 text not null check (sha256 ~ '^[a-f0-9]{64}$'),
  mime text not null check (mime in ('image/png','image/jpeg')),
  payload text not null check (octet_length(payload) between 1 and 2000000),
  primary key (project_id, sha256)
);
alter table public.question_figures enable row level security;
revoke all on public.question_figures from public, anon, authenticated;
grant select on public.question_figures to authenticated;
create policy "Read your own practice figures" on public.question_figures
  for select to authenticated using (
    project_id in (select id from public.projects where user_id = (select auth.uid()))
  );

-- Original notes are fetched only inside feedback. Keep these read-only rows
-- separate from the exam, project JSON, share files and model input.
create table public.review_originals (
  project_id uuid not null references public.projects(id) on delete cascade,
  item_id text not null check (char_length(item_id) between 1 and 120),
  originals jsonb not null check (jsonb_typeof(originals)='array' and jsonb_array_length(originals)>0),
  note text not null default '',
  primary key (project_id,item_id)
);
alter table public.review_originals enable row level security;
revoke all on public.review_originals from public, anon, authenticated;
grant select on public.review_originals to authenticated;
create policy "Read original wording for your own project" on public.review_originals
  for select to authenticated using (
    project_id in (select id from public.projects where user_id = (select auth.uid()))
  );
