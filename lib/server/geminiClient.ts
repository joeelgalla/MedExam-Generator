import { GoogleGenAI, type GenerateContentParameters } from '@google/genai';

export const NEON = 'gemini-4-neon';
export const HYDROGEN = 'gemini-4-hydrogen';
export const DEFAULT_VERTEX_PROJECT = 'ai-assistant-cli-490505';
export const DEFAULT_VERTEX_LOCATION = 'global';

function parseVertexCredentials(raw?: string): Record<string, unknown> | null {
  const trimmed = raw?.trim();
  if (!trimmed) return null;
  try {
    const parsed = JSON.parse(trimmed);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed)
      ? (parsed as Record<string, unknown>)
      : null;
  } catch {
    return null;
  }
}

export function hasGeminiConfig(env: NodeJS.ProcessEnv = process.env): boolean {
  const rawVertexCreds = env.GOOGLE_VERTEX_CREDENTIALS_JSON?.trim();
  if (rawVertexCreds) {
    return parseVertexCredentials(rawVertexCreds) !== null;
  }
  return Boolean(env.GEMINI_API_KEY?.trim());
}

export function geminiRoute(env: NodeJS.ProcessEnv = process.env): 'vertex' | 'api_key' {
  return env.GOOGLE_VERTEX_CREDENTIALS_JSON?.trim() ? 'vertex' : 'api_key';
}

// Only the two approved IDs can reach the SDK. Keep writing and tutoring
// independently configurable, without trusting a client or an old override.
export function primaryModel(role: 'writer' | 'tutor', env: NodeJS.ProcessEnv = process.env) {
  const value = role === 'writer' ? env.GEMINI_QUESTION_MODEL : env.GEMINI_TUTOR_MODEL;
  return value?.trim() === HYDROGEN ? HYDROGEN : NEON;
}

function neonUnavailable(error: unknown): boolean {
  const e = error as {status?: number; code?: number; message?: string} | null;
  const status = e?.status ?? e?.code;
  if (status !== 403 && status !== 404) return false;
  const message = e?.message ?? '';
  if (/quota|billing|payment|api key|credential|service.disabled|authentication|safety|blocked content/i.test(message)) return false;
  return /gemini-4-neon|publisher model|access to (?:this |the )?model|model (?:is )?not (?:found|available|enabled|supported)|verified enterprise/i.test(message);
}

// An entitlement refusal happens before generation. Do not retry a timeout,
// quota failure, incomplete answer or any request that may have produced tokens.
// Reuse the exact same provider and credentials for the one permitted fallback.
export async function generateForRole(
  ai: GoogleGenAI,
  role: 'writer' | 'tutor',
  request: Omit<GenerateContentParameters, 'model'>,
) {
  const model = primaryModel(role);
  const start = Date.now();
  try {
    const response = await ai.models.generateContent({ ...request, model });
    return {model, response};
  } catch (error) {
    if (model !== NEON || !neonUnavailable(error)) throw error;
    const timeout = request.config?.httpOptions?.timeout;
    const remaining = timeout === undefined ? undefined : timeout - (Date.now() - start);
    if (remaining !== undefined && remaining <= 0) throw error;
    const response = await ai.models.generateContent({
      ...request, model: HYDROGEN,
      config: { ...request.config, httpOptions: { ...request.config?.httpOptions, timeout: remaining } },
    });
    return {model:HYDROGEN, response};
  }
}

export function responseModelMeta(
  requestedModel: string,
  response?: { modelVersion?: string } | null,
): { model: string; modelVersion?: string } {
  const version = typeof response?.modelVersion === 'string' ? response.modelVersion.trim() : '';
  return version ? { model: requestedModel, modelVersion: version } : { model: requestedModel };
}

export function safeErrorSummary(error: unknown): { status: number | null; code: string | null; name: string | null } {
  const e = error as { status?: unknown; code?: unknown; name?: unknown } | null;
  const status = typeof e?.status === 'number' ? e.status : typeof e?.code === 'number' ? e.code : null;
  const code = typeof e?.code === 'string' ? e.code : null;
  const name = typeof e?.name === 'string' ? e.name : null;
  return { status, code, name };
}

export function createGeminiClient(env: NodeJS.ProcessEnv = process.env): GoogleGenAI {
  const rawVertexCreds = env.GOOGLE_VERTEX_CREDENTIALS_JSON?.trim();
  if (rawVertexCreds) {
    const credentials = parseVertexCredentials(rawVertexCreds);
    if (!credentials) {
      throw new Error('Server configuration error: invalid Vertex AI credentials JSON.');
    }
    const project =
      env.GOOGLE_CLOUD_PROJECT?.trim() ||
      (typeof credentials.project_id === 'string' ? credentials.project_id : '') ||
      (typeof credentials.quota_project_id === 'string' ? credentials.quota_project_id : '') ||
      DEFAULT_VERTEX_PROJECT;
    const location = env.GOOGLE_CLOUD_LOCATION?.trim() || DEFAULT_VERTEX_LOCATION;
    return new GoogleGenAI({
      vertexai: true,
      project,
      location,
      googleAuthOptions: { credentials },
    });
  }

  const apiKey = env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    throw new Error('Server configuration error: Gemini credentials not configured.');
  }
  return new GoogleGenAI({
    vertexai: false,
    apiKey,
  });
}
