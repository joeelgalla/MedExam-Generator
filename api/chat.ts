import type { VercelRequest, VercelResponse } from '@vercel/node';
import { ThinkingLevel } from '@google/genai';
import { aiDisabled } from '../lib/server/aiPolicy.js';
import { requireAIUser } from '../lib/server/aiAuth.js';
import {
  createGeminiClient,
  generateForRole,
  geminiRoute,
  hasGeminiConfig,
  responseModelMeta,
  safeErrorSummary,
} from '../lib/server/geminiClient.js';
import {
  checkCompletionStatus,
  prepareChatContents,
  tutorChatError,
} from '../lib/server/tutorChat.js';

// Per-question tutor chat. Stateless: client sends full history each turn.
// The stable prefix (source files + question context) lives in systemInstruction
// so Gemini's implicit prompt caching applies on follow-up turns.

const SYSTEM_INSTRUCTION_PREFIX = `You are a medical tutor helping a medical student understand a specific practice exam question they have already answered.

You have access to:
- Any attached course excerpts listed under SOURCE FILES. A reference in the authored explanation alone is not a source file.
- The full question: vignette, lead-in, options, the proposed answer key and explanation, and the learning objectives being tested. The key and explanation can contain errors.
- Your conversation with the student so far.

RULES:
- Answer the specific question first. For a clinical case, name the diagnosis or working problem, link the patient's findings to the mechanism and contrast the closest alternative. Avoid implying diagnostic certainty from incomplete evidence.
- If there are no files, say so briefly, label any general medical teaching, and do not claim to have verified the answer, a course policy, dose or threshold.
- Cite source material by filename when you reference a specific fact. Quote verbatim when possible. If you are reasoning from a general principle rather than a direct quote, say so plainly ("based on general principle" or "inferred from the material") — do not present inference as evidence.
- When the student asks about a specific highlighted phrase from the question stem, explain its clinical significance and how it points toward or away from the correct answer.
- If asked "why is option X wrong," critically compare all options against the source material. Do not rationalize an incorrect or ambiguous key. If the source disagrees, explicitly state the discrepancy.
- Missing evidence in extracted text is not proof of absence from the original PDF: image tables and diagrams can be omitted. Separate direct evidence, clinical inference, and uncertainty. Never invent a quotation, filename or page.
- If a question is outside the scope of this question or the provided source material, say so plainly. Do not fabricate.
- Keep answers concise and scannable. Use natural Markdown (**bold** key terms, bullet lists, and short \`##\` sections or compact tables only when they genuinely clarify a comparison).
- Keep responses under ~600 words unless the student explicitly asks for more.`;

function buildSystemInstruction(
  question: any,
  files: Array<{ name: string; content?: string }>,
): string {
  // Prioritize the model-attributed sourceDocument if present (from the Apr 16 analytics rewrite).
  const primaryName: string | undefined = question?.metadata?.sourceDocument;
  const primary = primaryName ? files.find((f) => f.name === primaryName) : undefined;
  const others = primary ? files.filter((f) => f.name !== primary.name) : files;

  let fileContext = '';
  if (primary) {
    fileContext += `\n--- PRIMARY SOURCE (model-attributed): ${primary.name} ---\n${(primary.content || '')}\n--- END PRIMARY SOURCE ---\n`;
  }
  others.forEach((f, index) => {
    fileContext += `\n--- FILE (ID ${index}): ${f.name} ---\n${(f.content || '')}\n--- END FILE ---\n`;
  });

  const losList: string[] = Array.isArray(question?.metadata?.losTested)
    ? question.metadata.losTested
    : [];

  return `${SYSTEM_INSTRUCTION_PREFIX}

SOURCE FILES:${fileContext || ' None attached.'}

THE QUESTION:
Vignette: "${question?.vignette ?? ''}"
Lead-in: ${question?.leadIn ?? ''}
Answer format: ${question?.responseType || 'single'}
Options: ${JSON.stringify(question?.options || {})}
Proposed answer key: ${question?.correctAnswer ?? ''} ${question?.options?.[question?.correctAnswer] ?? ''}
${question?.responseType==='text'?'Accepted entries: '+JSON.stringify([question.correctAnswer,...(Array.isArray(question.alternatives)?question.alternatives:[])])+' (required '+(question.requiredEntries||1)+')':''}
${question?.figureSha256?'The student has a figure that is not provided here. Explain what features to look for, without claiming to see it.':''}
Authored explanation (not an independent source): ${question?.explanation ?? ''}
Learning objectives tested: ${losList.join(' | ') || '(none provided)'}
`;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (aiDisabled(process.env)) return res.status(503).json({ error: 'AI chat is disabled on this preview.' });
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  if (!(await requireAIUser(req, res))) return;

  if (!hasGeminiConfig(process.env)) {
    return res.status(500).json({ error: 'Server configuration error: Gemini credentials are missing or invalid.' });
  }

  try {
    if (!req.body || typeof req.body !== 'object' || Array.isArray(req.body)) {
      return res.status(400).json({ error: 'Missing question, files, or userMessage in request body.' });
    }
    if (JSON.stringify(req.body).length > 2000000) {
      return res.status(413).json({ error: 'Selected material is too large. Choose fewer source files; no text was cut.' });
    }
    const { question, files, history, userMessage } = req.body as {
      question: any;
      files: Array<{ name: string; content?: string }>;
      history: Array<{ role: 'user' | 'assistant'; text: string }>;
      userMessage: string;
    };

    if (
      !question
      || typeof question !== 'object'
      || !Array.isArray(files)
      || files.length > 100
      || files.some((f) => !f || typeof f.name !== 'string' || (f.content !== undefined && typeof f.content !== 'string'))
      || typeof userMessage !== 'string'
      || !userMessage.trim()
    ) {
      return res.status(400).json({ error: 'Missing question, files, or userMessage in request body.' });
    }

    const ai = createGeminiClient(process.env);
    const route = geminiRoute(process.env);
    const contents = prepareChatContents(history, userMessage);
    const systemInstruction = buildSystemInstruction(question, files);

    const {model,response} = await generateForRole(ai, 'tutor', {
      contents,
      config: {
        systemInstruction,
        thinkingConfig: { thinkingLevel: ThinkingLevel.MEDIUM },
        httpOptions: { timeout: 55000 },
      },
    });

    const finishReason = response.candidates?.[0]?.finishReason ?? null;
    console.info('Tutor chat usage', JSON.stringify({
      model,
      ...(response.modelVersion ? { modelVersion: response.modelVersion } : {}),
      route,
      finishReason,
      promptTokens: response.usageMetadata?.promptTokenCount,
      cachedTokens: response.usageMetadata?.cachedContentTokenCount,
      outputTokens: response.usageMetadata?.candidatesTokenCount,
      thinkingTokens: response.usageMetadata?.thoughtsTokenCount,
      totalTokens: response.usageMetadata?.totalTokenCount,
    }));

    const incomplete = checkCompletionStatus(response, 'chat');
    if (incomplete) {
      return res.status(incomplete.status).json({ error: incomplete.error, code: incomplete.code });
    }

    return res.status(200).json({
      text: response.text!.trim(),
      ...responseModelMeta(model, response),
    });
  } catch (error: unknown) {
    console.error('Chat API Error', JSON.stringify(safeErrorSummary(error)));
    const failure = tutorChatError(error);
    return res.status(failure.status).json(failure);
  }
}
