// Pure, browser-safe boundary check for verbatim quote matching in normalized text.
// `start` is inclusive and `end` is exclusive; `text` has normalized spaces.
const WORD_OR_DIGIT = /[\p{L}\p{N}]/u;
const DIGIT = /[0-9]/;
const ATTACHED_LEFT_SIGN = /[-+\u2212\u2013\u2014\u00B1<>≤≥=/]/;
const SPACED_LEFT_COMPARATOR = /[<>\u2264\u2265\u00B1\u2212+=]/;
const RANGE_JOINER = /[-/\u2013\u2014]/;

export function quoteBoundary(text: string, start: number, end: number): boolean {
  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start || end > text.length) {
    return false;
  }

  const first = text[start];
  const last = text[end - 1];
  const before = start > 0 ? text[start - 1] : '';
  const after = end < text.length ? text[end] : '';

  // Never split a word or number on either edge (e.g. "0.5" inside "10.5", "5" inside "50").
  if (WORD_OR_DIGIT.test(first) && WORD_OR_DIGIT.test(before)) return false;
  if (WORD_OR_DIGIT.test(last) && WORD_OR_DIGIT.test(after)) return false;

  // Never split across a decimal point (e.g. "5" or ".5" inside "0.5", "0" or "0." inside "0.5").
  if (DIGIT.test(first) && before === '.') return false;
  if (first === '.' && start + 1 < end && DIGIT.test(text[start + 1]) && DIGIT.test(before)) return false;
  if (DIGIT.test(last) && after === '.' && end + 1 < text.length && DIGIT.test(text[end + 1])) return false;
  if (last === '.' && end - 2 >= start && DIGIT.test(text[end - 2]) && DIGIT.test(after)) return false;

  // Never split a two-character comparator (e.g. "= 7.30" inside "<= 7.30").
  if (first === '=' && (before === '<' || before === '>' || before === '!')) return false;
  if ((last === '<' || last === '>' || last === '!') && after === '=') return false;

  // Never drop an attached sign, comparator, or range separator before a number
  // (e.g. "2 SD" inside "-2 SD", "7.30" inside "<7.30", "20" inside "10-20").
  const startsWithNumber = DIGIT.test(first) || (first === '.' && start + 1 < end && DIGIT.test(text[start + 1]));
  if (startsWithNumber) {
    if (before && ATTACHED_LEFT_SIGN.test(before)) return false;
    // Also reject a space-separated comparator directly preceding a number (e.g. "7.30" inside "< 7.30").
    if (before === ' ') {
      let p = start - 1;
      while (p >= 0 && text[p] === ' ') p -= 1;
      if (p >= 0 && SPACED_LEFT_COMPARATOR.test(text[p])) return false;
    }
  }

  // Never split the left half of a compact numeric range/ratio (e.g. "10" inside "10-20" or "10/20")
  // or drop a trailing slash unit/compound component (e.g. "50 mg/kg" inside "50 mg/kg/day").
  if (DIGIT.test(last) && after && RANGE_JOINER.test(after) && end + 1 < text.length && DIGIT.test(text[end + 1])) {
    return false;
  }
  if (WORD_OR_DIGIT.test(last) && after === '/' && end + 1 < text.length && WORD_OR_DIGIT.test(text[end + 1])) {
    return false;
  }

  return true;
}
