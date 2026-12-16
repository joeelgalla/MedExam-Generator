import { billingError } from './billingError.ts';
import { quoteBoundary } from '../quoteBoundary.ts';
export type SourceFile = { name: string; content: string };
export type VerifiedEvidence = { fileId: number; quote: string };
export type SourceAnalysisFinding = 'supported' | 'partial' | 'conflicting' | 'not_found';

const NOT_FOUND_ANALYSIS = 'The AI did not locate a supporting passage in the uploaded text for this question. This does not establish that the answer is wrong or that the original PDF lacks the evidence: image tables and diagrams may be missing from extracted text. Check the original referenced page.';
const MAX_CONTEXT_EXPAND = 160;
const BULLET_LINE_START = /^[ \t]*(?:[-•*●▪◦]|\d+[.)])\s/;

// Strict typography-only folding for matching verbatim file passages:
// - Uses NFC (never NFKC, so superscripts/fractions like 10² never collapse into digits like 102)
// - Folds only curly quotes, typographic dashes (preserving minus signs; never deletes '-'),
//   soft hyphens / zero-width chars, escaped \n/\r/\t, and whitespace runs.
// - Never folds digits, decimals, units, <, >, or signs next to numbers.
function buildNormalizedMap(raw: string): { norm: string; starts: number[]; ends: number[] } {
  const text = raw.normalize('NFC');
  const chars: string[] = [];
  const starts: number[] = [];
  const ends: number[] = [];

  let i = 0;
  let inSpace = true; // trim leading whitespace

  while (i < text.length) {
    const ch = text[i];

    // Skip soft hyphens and zero-width characters
    if (ch === '\u00AD' || ch === '\u200B' || ch === '\uFEFF') {
      i += 1;
      continue;
    }

    // Treat literal escaped \n, \r, \t as whitespace
    if (ch === '\\' && i + 1 < text.length && (text[i + 1] === 'n' || text[i + 1] === 'r' || text[i + 1] === 't')) {
      if (!inSpace) {
        chars.push(' ');
        starts.push(i);
        ends.push(i + 2);
        inSpace = true;
      } else if (ends.length > 0) {
        ends[ends.length - 1] = i + 2;
      }
      i += 2;
      continue;
    }

    // Collapse whitespace runs
    if (/\s/.test(ch)) {
      if (!inSpace) {
        chars.push(' ');
        starts.push(i);
        ends.push(i + 1);
        inSpace = true;
      } else if (ends.length > 0) {
        ends[ends.length - 1] = i + 1;
      }
      i += 1;
      continue;
    }

    let mapped = ch;
    if (ch === '\u2018' || ch === '\u2019') mapped = "'";
    else if (ch === '\u201C' || ch === '\u201D') mapped = '"';
    else if (ch === '\u2013' || ch === '\u2014' || ch === '\u2212') mapped = '-';

    chars.push(mapped);
    starts.push(i);
    ends.push(i + 1);
    inSpace = false;
    i += 1;
  }

  // Trim trailing whitespace entry
  if (chars.length > 0 && chars[chars.length - 1] === ' ') {
    chars.pop();
    starts.pop();
    ends.pop();
  }

  return { norm: chars.join(''), starts, ends };
}

function isSentenceEnd(text: string, idx: number): boolean {
  const ch = text[idx];
  if (ch !== '.' && ch !== '!' && ch !== '?') return false;
  if (ch === '.' && idx > 0 && /[0-9]/.test(text[idx - 1]) && idx + 1 < text.length && /[0-9]/.test(text[idx + 1])) {
    return false; // decimal point
  }
  const next = idx + 1 < text.length ? text[idx + 1] : '';
  if (next === '' || next === '\n' || next === '\r') return true;
  if (!/\s/.test(next)) return false;
  if (ch === '.') {
    // Avoid breaking inside inline abbreviations like "i.v. fluid", "e.g. avoid", "vs. oral".
    let p = idx + 1;
    while (p < text.length && (text[p] === ' ' || text[p] === '\t')) p += 1;
    if (p < text.length && /[a-z]/.test(text[p])) return false;
  }
  return true;
}

// Expand a verified verbatim span to its containing sentence or single line so
// leading negations (e.g. "Do not ...") and comparators are preserved without
// pulling in unrelated surrounding sentences, paragraphs, or long table rows.
function expandToSentenceOrLine(text: string, start: number, end: number): string {
  const minStart = Math.max(0, start - MAX_CONTEXT_EXPAND);
  let expStart = start;
  let foundStart = start === 0;
  let clauseStart = -1;
  for (let i = start - 1; i >= minStart; i -= 1) {
    const ch = text[i];
    if (ch === ';' && clauseStart < 0) clauseStart = i + 1;
    if (ch === '\n') {
      const restOfLine = text.slice(i + 1, end);
      const prevChar = i > 0 ? text[i - 1] : '';
      if (
        prevChar === '\n'
        || BULLET_LINE_START.test(restOfLine)
        || /^[ \t]*[A-Z]/.test(restOfLine)
        || /[.!?;:]/.test(prevChar)
      ) {
        expStart = i + 1;
        foundStart = true;
        break;
      }
    }
    if (isSentenceEnd(text, i)) {
      expStart = i + 1;
      foundStart = true;
      break;
    }
    if (i === 0) {
      expStart = 0;
      foundStart = true;
      break;
    }
  }
  if (!foundStart) {
    // No sentence/line break within window (e.g. long unbroken table dump):
    // stop at a semicolon clause boundary if present, else preserve exact quote start.
    expStart = clauseStart >= 0 ? clauseStart : start;
  }

  const maxEnd = Math.min(text.length, end + MAX_CONTEXT_EXPAND);
  let expEnd = end;
  if (!(end > 0 && isSentenceEnd(text, end - 1))) {
    let foundEnd = end >= text.length;
    let clauseEnd = -1;
    for (let i = end; i < maxEnd; i += 1) {
      const ch = text[i];
      if (ch === ';' && clauseEnd < 0) clauseEnd = i;
      if (isSentenceEnd(text, i)) {
        expEnd = i + 1;
        foundEnd = true;
        break;
      }
      if (ch === '\n') {
        const nextLine = text.slice(i + 1, maxEnd);
        if (
          nextLine.startsWith('\n')
          || BULLET_LINE_START.test(nextLine)
          || /^[ \t]*[A-Z]/.test(nextLine)
          || i + 1 >= text.length
        ) {
          expEnd = i;
          foundEnd = true;
          break;
        }
      }
      if (i === text.length - 1) {
        expEnd = text.length;
        foundEnd = true;
        break;
      }
    }
    if (!foundEnd) {
      expEnd = clauseEnd >= 0 ? clauseEnd : end;
    }
  }

  return text.slice(expStart, expEnd).trim();
}

// Match the quote strictly against the supplied file with token/numeric boundary
// verification, trying later occurrences before failing, and return the containing
// verbatim sentence or line from the file itself.
export function extractMatchedPassage(fileContent: string, quote: string): string | null {
  const normalizedQuote = buildNormalizedMap(quote).norm;
  if (normalizedQuote.length < 15) return null;

  const contentNfc = fileContent.normalize('NFC');
  const mapped = buildNormalizedMap(contentNfc);

  let searchFrom = 0;
  while (searchFrom <= mapped.norm.length - normalizedQuote.length) {
    const idx = mapped.norm.indexOf(normalizedQuote, searchFrom);
    if (idx < 0) return null;

    if (quoteBoundary(mapped.norm, idx, idx + normalizedQuote.length)) {
      const start = mapped.starts[idx];
      const end = mapped.ends[idx + normalizedQuote.length - 1];
      return expandToSentenceOrLine(contentNfc, start, end);
    }

    searchFrom = idx + 1;
  }

  return null;
}

// A model supplies an index, never a filename or an invented page citation.
// This checks quotation fidelity and returns both the verified file passages,
// the AI interpretation alone, and the rendered markdown text.
export function verifySourceAnalysis(
  result: unknown,
  files: SourceFile[],
): { finding: SourceAnalysisFinding; evidence: VerifiedEvidence[]; analysis: string; text: string } {
  const r = result as any;
  if (!r || !['supported', 'partial', 'conflicting', 'not_found'].includes(r.finding)
    || typeof r.analysis !== 'string' || !r.analysis.trim() || r.analysis.length > 6000
    || !Array.isArray(r.evidence) || r.evidence.length > 5) {
    throw new Error('Invalid source analysis response.');
  }
  const finding = r.finding as SourceAnalysisFinding;
  if (finding === 'not_found') {
    if (r.evidence.length) throw new Error('Inconsistent source analysis response.');
    const text = `**No matching evidence found in the supplied text**\n${NOT_FOUND_ANALYSIS}\n\n**Search scope:** ${files.map(f => f.name).join('; ')}`;
    return { finding, evidence: [], analysis: NOT_FOUND_ANALYSIS, text };
  }
  if (!r.evidence.length) throw new Error('Source analysis returned no supporting quotations.');

  const verifiedEvidence: VerifiedEvidence[] = [];
  const blocks = r.evidence.map((e: any) => {
    if (!Number.isInteger(e.fileId) || !files[e.fileId] || typeof e.quote !== 'string' || e.quote.length > 4000) {
      throw new Error('The AI quotation could not be matched to the supplied file.');
    }
    const matched = extractMatchedPassage(files[e.fileId].content, e.quote);
    if (!matched) {
      throw new Error('The AI quotation could not be matched to the supplied file.');
    }
    verifiedEvidence.push({ fileId: e.fileId, quote: matched });
    return `**Source:** ${files[e.fileId].name}\n**Matched passage:** ${matched}`;
  });

  const label = {
    supported: 'Supporting passage found',
    partial: 'Partial support found',
    conflicting: 'Possible disagreement with the answer key',
  }[finding];
  const analysis = r.analysis.trim();
  const text = `**${label}**\n${blocks.join('\n\n')}\n\n**AI interpretation:** ${analysis}\n\nQuoted text was matched to the uploaded file. Its clinical interpretation is an AI assessment; check the original page for tables, diagrams and context.`;
  return { finding, evidence: verifiedEvidence, analysis, text };
}

export function renderSourceAnalysis(result: unknown, files: SourceFile[]): string {
  return verifySourceAnalysis(result, files).text;
}

export function sourceAnalysisError(error: unknown): { status: number; error: string } {
  const billing = billingError(error);
  if (billing) return billing;
  const e = error as { status?: number; code?: number; name?: string; message?: string };
  const message = typeof e?.message === 'string' ? e.message : '';
  const status = e?.status || e?.code;
  if (status === 503 || /\b503\b|UNAVAILABLE|high demand/i.test(message)) return { status: 503, error: 'Gemini is temporarily busy. Source analysis did not complete. Try again shortly; your answers are unchanged.' };
  if (status === 504 || e?.name === 'AbortError' || /\b504\b|DEADLINE_EXCEEDED|timed?\s*out/i.test(message)) return { status: 504, error: 'Source analysis timed out. Try again or select fewer source files; your answers are unchanged.' };
  if (status === 429 || /\b429\b|RESOURCE_EXHAUSTED/i.test(message)) return { status: 429, error: 'Gemini has reached its request or quota limit. Source analysis did not complete. Try again later or check the API quota.' };
  if (status === 404 || /\b404\b|NOT_FOUND/.test(message)) return { status: 404, error: 'The configured source-analysis model is unavailable. The app owner needs to check the server model setting.' };
  if (status === 403 || /\b403\b|PERMISSION_DENIED/i.test(message)) return { status: 403, error: 'The source-analysis service could not access Gemini. Check the server API access.' };
  return { status: 502, error: 'Source analysis could not produce a checked quotation. Try again or consult the original referenced page.' };
}
