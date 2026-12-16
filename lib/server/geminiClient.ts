import { GoogleGenAI } from '@google/genai';

export const DEFAULT_QUESTION_MODEL = 'gemini-3.8-flash';
export const DEFAULT_FLASH_MODEL = 'gemini-3.8-flash';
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

export function questionModel(env: NodeJS.ProcessEnv = process.env): string {
  return env.GEMINI_QUESTION_MODEL?.trim() || DEFAULT_QUESTION_MODEL;
}

export function flashModel(env: NodeJS.ProcessEnv = process.env): string {
  return env.GEMINI_FLASH_MODEL?.trim() || DEFAULT_FLASH_MODEL;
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
