import { billingError } from './billingError.ts';

export type TutorTurn = {
  role: 'user' | 'model';
  parts: Array<{ text: string }>;
};

const BLOCKED_FINISH_REASONS = new Set([
  'SAFETY',
  'RECITATION',
  'BLOCKLIST',
  'PROHIBITED_CONTENT',
  'SPII',
  'IMAGE_SAFETY',
  'IMAGE_PROHIBITED_CONTENT',
  'IMAGE_RECITATION',
]);

const MAX_PRIOR_ANALYSIS_CHARS = 8000;

// Legacy web clients appended transport failures into chatMessages as assistant
// turns starting with "Error: " or "AI access is unavailable".
export function isKnownClientErrorTurn(text: string): boolean {
  const trimmed = text.trim();
  return /^Error:\s+/i.test(trimmed) || /^AI access is unavailable\b/i.test(trimmed);
}

// Move any leading assistant message (Deep Dive source analysis prepended by
// QuestionTutorPanel) into the first user turn as bounded reference data so
// systemInstruction never accepts text from history and Gemini contents always
// start with a user turn without prefilled model turns. Also remove legacy
// client error turns together with the user turn that triggered them.
export function prepareChatContents(history: unknown, userMessage: string): TutorTurn[] {
  const safeHistory = Array.isArray(history) ? history : [];
  const raw: Array<{ role: 'user' | 'model'; text: string }> = [];

  for (const item of safeHistory) {
    if (!item || typeof item !== 'object') continue;
    const roleRaw = (item as { role?: unknown }).role;
    const textRaw = (item as { text?: unknown }).text;
    if (typeof textRaw !== 'string') continue;
    const text = textRaw.trim();
    if (!text) continue;
    if (roleRaw !== 'user' && roleRaw !== 'assistant') continue;
    raw.push({ role: roleRaw === 'assistant' ? 'model' : 'user', text });
  }

  const leadingModels: string[] = [];
  while (raw.length > 0 && raw[0].role === 'model') {
    const first = raw.shift()!;
    if (!isKnownClientErrorTurn(first.text)) {
      leadingModels.push(first.text);
    }
  }
  const priorSourceAnalysis = leadingModels.length > 0
    ? leadingModels.join('\n\n').slice(0, MAX_PRIOR_ANALYSIS_CHARS)
    : null;

  // Drop legacy client error assistant turns AND the immediately preceding user turn that failed.
  const cleaned: Array<{ role: 'user' | 'model'; text: string }> = [];
  for (const turn of raw) {
    if (turn.role === 'model' && isKnownClientErrorTurn(turn.text)) {
      if (cleaned.length > 0 && cleaned[cleaned.length - 1].role === 'user') {
        cleaned.pop();
      }
      continue;
    }
    cleaned.push(turn);
  }

  cleaned.push({ role: 'user', text: userMessage.trim() });

  if (priorSourceAnalysis && cleaned[0]?.role === 'user') {
    cleaned[0] = {
      role: 'user',
      text: `Earlier AI source analysis shown before this chat (AI-generated summary, not an independent source):\n${priorSourceAnalysis}\n\nStudent question:\n${cleaned[0].text}`,
    };
  }

  // Guarantee strict user/model alternation after any client edge cases.
  const contents: TutorTurn[] = [];
  for (const turn of cleaned) {
    const prev = contents[contents.length - 1];
    if (prev && prev.role === turn.role) {
      prev.parts[0].text = `${prev.parts[0].text}\n\n${turn.text}`;
    } else {
      contents.push({ role: turn.role, parts: [{ text: turn.text }] });
    }
  }

  return contents;
}

export function checkCompletionStatus(
  response: {
    text?: string;
    promptFeedback?: { blockReason?: string };
    candidates?: Array<{ finishReason?: string }>;
  } | null | undefined,
  kind: 'chat' | 'analyze',
): { status: number; code: string; error: string } | null {
  const blockReason = response?.promptFeedback?.blockReason;
  const finishReason = response?.candidates?.[0]?.finishReason;

  if ((blockReason && blockReason !== 'BLOCK_REASON_UNSPECIFIED') || (finishReason && BLOCKED_FINISH_REASONS.has(finishReason))) {
    return {
      status: 502,
      code: 'blocked',
      error: kind === 'chat'
        ? 'The AI reply was blocked by a safety or content filter. Rephrase your question or try again.'
        : 'Source analysis was blocked by a safety or content filter. Try again or consult the original referenced page.',
    };
  }

  if (finishReason === 'MAX_TOKENS') {
    return {
      status: 502,
      code: 'truncated',
      error: kind === 'chat'
        ? 'The AI reply hit its length limit and was cut off. Ask a narrower question or try again.'
        : 'Source analysis hit its length limit before finishing. Try again with fewer source files.',
    };
  }

  if (finishReason && finishReason !== 'STOP') {
    return {
      status: 502,
      code: 'incomplete',
      error: kind === 'chat'
        ? 'The AI reply ended unexpectedly before finishing. Please try again.'
        : 'Source analysis ended unexpectedly before finishing. Try again or consult the original referenced page.',
    };
  }

  const text = typeof response?.text === 'string' ? response.text.trim() : '';
  if (!text) {
    return {
      status: 502,
      code: 'empty_response',
      error: kind === 'chat'
        ? 'The AI model returned an empty reply. Please try again.'
        : 'Source analysis returned an empty response. Try again or consult the original referenced page.',
    };
  }

  return null;
}

export function tutorChatError(error: unknown): { status: number; error: string } {
  const billing = billingError(error);
  if (billing) return { status: billing.status, error: billing.error };

  const e = error as { status?: number; code?: number; name?: string; message?: string };
  const status = e?.status || e?.code;
  const msg = typeof e?.message === 'string' ? e.message : String(error || '');

  if (status === 403 || /\b403\b|PERMISSION_DENIED/.test(msg)) {
    return { status: 403, error: 'API access denied. The server API key or Vertex credentials may be invalid.' };
  }
  if (status === 404 || /\b404\b|NOT_FOUND/.test(msg)) {
    return { status: 404, error: 'The configured AI tutor model is unavailable. The app owner needs to check the server model setting.' };
  }
  if (status === 429 || /\b429\b|RESOURCE_EXHAUSTED/.test(msg)) {
    return { status: 429, error: 'Rate limit exceeded. Please wait a moment and try again.' };
  }
  if (status === 503 || /\b503\b|UNAVAILABLE/.test(msg)) {
    return { status: 503, error: 'The AI model is temporarily overloaded. Please try again shortly.' };
  }
  if (status === 504 || e?.name === 'AbortError' || /\b504\b|DEADLINE_EXCEEDED|timed?\s*out/i.test(msg)) {
    return { status: 504, error: 'The AI tutor timed out before completing a reply. Please try again.' };
  }
  if (status === 400 || /\b400\b|INVALID_ARGUMENT/.test(msg)) {
    return { status: 400, error: 'The AI tutor request could not be processed. Try a shorter question or fewer source files.' };
  }

  return { status: 500, error: 'Unable to generate a reply. The context may be too large or the service is busy.' };
}
