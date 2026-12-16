// Optional, readable blocks inside explanation. Older clients, exports and print
// still get the full teaching text. An unfamiliar format falls back to plain text.
export const letters = ['A', 'B', 'C', 'D'] as const;
const sheetHeading = '\n\nTopic cheat sheet\n\n';

export function parseLesson(text = '') {
  const [body, sheet] = text.replace(/\r\n/g, '\n').split(sheetHeading);
  const blocks = body.trim().split(/\n\n+/);
  if (blocks.length !== 9) return null;
  const headings = ['Key clue\n', 'Why it fits\n', ...letters.map(k => k+'. '),
    'What would change the answer?\n', 'Remember\n', 'Sources\n'];
  if (!blocks.every((b,i) => b.startsWith(headings[i]) && b.slice(headings[i].length).trim())) return null;
  const values = blocks.map((b,i) => b.slice(headings[i].length).trim());
  return { clue: values[0], why: values[1], reasons: values.slice(2,6), flip: values[6],
    takeaway: values[7], sources: values[8], sheet };
}

export function parseSheet(text: string) {
  const [summary, walk] = text.split('\n\nWorked example\n\n');
  if (!walk) return null;
  const sections = summary.split('\n\n').map(part => part.split('\n'));
  const [sequence, scale] = walk.split('\n\nCompare\n');
  const steps = sequence.split('\n\n').map(part => part.split('\n'));
  if ([...sections,...steps].some(([title,...lines]) => !title || !lines.length)) return null;
  const parseBars = (block:string) => {
    const values = block.split('\n').map(line => {
      const m = /^(.+?) (\d+(?:\.\d+)?) (\S+)$/.exec(line);
      return m ? { label:m[1], value:Number(m[2]), unit:m[3] } : null;
    });
    const [a,b] = values;
    if (values.length !== 2 || !a || !b || a.unit !== b.unit ||
        !Number.isFinite(a.value+b.value) || b.value<=0) return null;
    return [a,b];
  };
  const pairs = scale?.split('\nFinal step\n').map(parseBars);
  if (pairs && (pairs.length > 2 || pairs.some(pair=>!pair) ||
      pairs[0]?.[0].unit !== (pairs[1] || pairs[0])?.[0].unit)) return null;
  return {sections,steps,bars:pairs?.[0],finalBars:pairs?.[1]};
}
