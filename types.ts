
export interface UploadedFile {
  id: string;
  name: string;
  type: 'pdf' | 'docx' | 'txt' | 'xlsx' | 'pptx' | 'image';
  content: string;
  size: number;
  topicIds?: string[];
  kind?: 'supplement';
}

export interface BlueprintSection {
  id: string;
  title: string; // e.g., "Week 47", "Clinical Skills"
  description: string;
  questionCount: string; // e.g. "10", "10-12", "5" (Replaces weight)
  files: UploadedFile[];
}

export enum QuestionSubtype {
  Diagnosis = 'diagnosis',
  Localization = 'localization',
  NextStepManagement = 'next_step_management',
  NextInvestigation = 'next_investigation',
  CounselingSafety = 'counseling_safety',
  Pathophysiology = 'pathophysiology',
  CriteriaOrScore = 'criteria_or_score',
  DomainMatching = 'domain_matching',
  PrognosisFactor = 'prognosis_factor',
  IndicativeSignOrSymptom = 'indicative_sign_or_symptom',
  SideEffectOrAdverseEffect = 'side_effect_or_adverse_effect',
  DrugInteraction = 'drug_interaction',
  EthicsOrConsent = 'ethics_or_consent',
  PreventionFramework = 'prevention_framework',
  SocialDeterminantsOrSystemNavigation = 'social_determinants_or_system_navigation',
}

export enum CognitiveLevel {
  L1_1 = '1.1',
  L1_2 = '1.2',
  L1_3 = '1.3',
}

export type DifficultyLevel = 'standard' | 'hard' | 'expert';

export type PracticeMode = 'balanced' | 'focused' | 'targeted';

export interface QuestionMetadata {
  losTested: string[];
  cluster: string;
  cognitiveLevel: CognitiveLevel;
  subtype: QuestionSubtype;
  week: number;
  sourceDocument?: string; // Filename of the lecture material doc that most directly inspired this question (optional for backward compat with pre-2026-04-16 exams)
  isMaintenance?: boolean; // Regenerated question on a previously-mastered LO to prevent forgetting — shown with a "Maintenance" badge.
  // Optional imported-bank identifiers. The registry travels with a private exam.
  objectiveIds?: string[];
  topicId?: string;
  bucketId?: string;
  itemId?: string;
  caseId?: string;
  sources?: Array<{ title: string; page?: number; url?: string; accessed?: string; quote?: string; kind?: 'supplement' }>;
  coverageNote?: string; // The specific written task sampled, not whole-objective mastery.
  rechecksItemId?: string; // A new case explicitly retesting a previously missed task.
}

export interface ExamQuestion {
  id: number;
  vignette: string;
  leadIn: string;
  options: Record<string,string>;
  correctAnswer: string;
  // Additional formats for imported source questions only. The generator stays A–D.
  responseType?: 'multiple' | 'text';
  alternatives?: string[];
  requiredEntries?: number;
  figureSha256?: string;
  personalSource?: true;
  explanation: string;
  metadata: QuestionMetadata;
}

export interface ExamAttempt {
  id: string;
  examId?: string; // Legacy attempts can still be opened directly by attempt ID.
  difficulty?: DifficultyLevel;
  date: string;
  score: number;
  totalQuestions: number;
  answers: Record<number, string>; // questionId -> selectedOption
  questions: ExamQuestion[]; // Store copy of questions to analyze metadata later even if generated randomly
  flaggedQuestions?: number[]; // Question IDs the user flagged (optional for backward compat)
}

export interface ActiveExamState {
  // Optional one-at-a-time mode. checked is the immutable prefix in case order.
  step?: {at:number; checked:number};
  questions: ExamQuestion[];
  userAnswers: Record<number, string>;
  flaggedQuestions: number[]; // Array of Question IDs
  status: 'active' | 'completed';
  configOpen: boolean;
  questionCount: number;
  difficulty: DifficultyLevel;
  practiceMode?: PracticeMode; // Optional for backward compat — default 'balanced'.
  examId?: string;
  attemptId?: string;
  title?: string;
  durationMinutes?: number;
  startedAt?: number;
  endsAt?: number;
  recoveredFromAttemptId?: string;
  selectedSectionIds?: string[];
}

export interface ObjectiveRegistry {
  id: string;
  objectives: Record<string, { topicId: string; text?: string; assessmentType?: 'knowledge' | 'skill'; sourceTopicIds?: string[] }>;
  topics: Record<string, { title: string; bucketId: string }>;
  buckets: Record<string, string>;
}

export type ExamAttachment = {label:string; text?:string; figureSha256?:string};
export type PracticeFigures = Record<string,{mime:'image/png'|'image/jpeg'; payload:string}>;

export interface SavedExam {
  // Owner-defined provenance stays outside the question and tutor payload.
  studyPriority?: Record<string, {rank:number; tags:string[]}>;
  attachments?: ExamAttachment[];
  format: 'medexam-exam';
  version: 1;
  examId: string;
  retired?: boolean; // Withdrawn from new practice; saved attempts and backups remain intact.
  contentRevision?: number; // Higher revisions replace the bank, never saved attempt snapshots.
  title: string;
  durationMinutes: number;
  instructions: string;
  registry?: ObjectiveRegistry;
  questions: ExamQuestion[];
}

export interface Project {
  id: string;
  userId: string; // ADDED: To segregate data by user
  name: string;
  description: string;
  questionWritingInstructions?: string;
  styleExamples?: ExamQuestion[];
  // Writing references are separate from teaching sources and never sent to the tutor.
  examReferenceFiles?: UploadedFile[];
  sourcePolicy?: 'course-first' | 'all-sources';
  registry?: ObjectiveRegistry;
  savedExams?: SavedExam[];
  practiceFigures?: PracticeFigures;
  archivedExams?: ActiveExamState[];
  storageMode?: 'local' | 'cloud';
  syncPending?: boolean;
  syncNotice?: string;
  cloudSyncedAt?: string;
  allowOnlineAI?: boolean;
  lastModified: string;
  
  referenceTotalQuestions: number; // The denominator for the section counts (e.g. 40, 50, 100)
  
  // New Structure: specific learning objectives file is usually global, 
  // but content is bucketed.
  learningObjectivesFiles: UploadedFile[]; 
  blueprint: BlueprintSection[]; // The buckets (Week 48, Clinical Skills, etc.)

  examHistory: ExamAttempt[];
  voidedAttemptIds?: string[]; // Withdrawn accidental submissions must not return from an older device copy.
  activeExam: ActiveExamState;
}

export interface GenerationConfig {
  apiKey: string;
  model: string;
}

// Tutor conversations stay in the signed-in tab, separate from saved exam data.
export interface TutorReply {
  text: string;
  model?: string;
  modelVersion?: string;
  analysis?: string;
  finding?: 'supported'|'partial'|'conflicting'|'not_found';
  evidence?: {fileId:string;fileName:string;quote:string}[];
}

export interface ChatMessage {
  role: 'user' | 'assistant';
  text: string;
}
