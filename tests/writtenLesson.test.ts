import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import { parseLesson, parseSheet } from '../services/writtenLesson.ts';

const guide = 'Chapter\n• Rule\n\nWorked example\n\nChoose a scale\nFirst step\n\nRead the result\nSecond step\n\nCompare\nReadout 2 units\nLimit 5 units';
const sample = ['Key clue\nSignal', 'Why it fits\nReason', 'A. First possibility', 'B. Second possibility', 'C. Third possibility', 'D. Fourth possibility',
  'What would change the answer?\nA changed observation', 'Remember\nRule to keep', 'Sources\nExample page 1', 'Topic cheat sheet',guide].join('\n\n');

test('written lessons stay plain text in older clients, partial or malformed content falls back', () => {
  assert.equal(parseLesson('Plain text'),null);
  assert.equal(parseLesson(sample.replace('C. Third','A. Third')),null);
  const parsed=parseLesson(sample.replaceAll('\n','\r\n'));
  assert.equal(parsed?.reasons[2],'Third possibility');
  assert.equal(parsed?.sheet,guide);
  assert.equal(parseSheet(guide)?.steps[1][1],'Second step');
  assert.equal(parseSheet(guide)?.bars?.[0]?.value,2);
  assert.equal(parseSheet(guide.replace('5 units','5 seconds')),null);
  assert.equal(parseSheet(guide.replace('5 units','0 units')),null);
});

test('guided set hides teaching and answer hints until submission, then presents options and flags',async()=>{
  const bundle=await build({stdin:{contents:`
    import React from 'react';
    import {renderToStaticMarkup as render} from 'react-dom/server';
    import QuestionCard from './components/QuestionCard';
    import {GuidedReview} from './components/WrittenLesson';
    const question={id:1,vignette:'A scenario',leadIn:'What happens?',options:{A:'Red',B:'Green',C:'Blue',D:'Yellow'},correctAnswer:'A',explanation:${JSON.stringify(sample)},metadata:{losTested:[],subtype:'unwanted_hint',cluster:'hidden',cognitiveLevel:'1.3'}};
    function show(submitted,answer) {
      return render(<GuidedReview questions={[question]} answers={{1:answer}} flagged={[1]} submitted={submitted}>
        {(q,i)=><QuestionCard key={i} index={i} question={q} selectedOption={answer} isFlagged isSubmitted={submitted} hideMetadata={!submitted} privatePractice/>}
      </GuidedReview>);
    }
    export const test=show(false,'B'),wrong=show(true,'B'),blank=show(true,null),right=show(true,'A');
  `,resolveDir:process.cwd(),loader:'tsx'},bundle:true,platform:'node',format:'cjs',write:false,packages:'external'});
  const mod={exports:{} as Record<string,string>};
  new Function('require','module','exports',bundle.outputFiles[0].text)(createRequire(import.meta.url),mod,mod.exports);
  const {test:active,wrong,blank,right}=mod.exports;
  assert.doesNotMatch(active,/unwanted hint|1\.3|Signal|Reason|Topic cheat sheet|possibility/);
  assert.match(wrong,/Topic cheat sheet/);
  assert.match(wrong,/Second possibility.*First possibility.*Third possibility.*Fourth possibility/s);
  assert.match(blank,/Start with this clue/);
  assert.match(right,/Needs review \(1\)/);
  assert.match(right,/Your answer · Correct/);
});
