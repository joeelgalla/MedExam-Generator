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
  const changed = guide+'\nFinal step\nReadout 2 units\nLimit 3 units';
  assert.equal(parseSheet(changed)?.bars?.[1].value,5);
  assert.equal(parseSheet(changed)?.finalBars?.[1].value,3);
  assert.equal(parseSheet(changed.replaceAll('3 units','3 days')),null);
});

test('guided set hides teaching and answer hints until submission, then presents options and flags',async()=>{
  const bundle=await build({stdin:{contents:`
    import React from 'react';
    import {renderToStaticMarkup as render} from 'react-dom/server';
    import { CaseText } from './components/CaseText';
    const grid='A scenario\\n\\nScores at 1 h / 2 h\\nGroup one\\nLine 1: 8 / 9\\nGroup two\\nLine 2: 12 / 13';
    export const formatted=render(<CaseText text={grid}/>),incomplete=render(<CaseText text={grid+' / 14'}/>);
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
  assert.match(mod.exports.formatted,/<caption.*Scores.*scope="col".*1 h.*2 h.*Group one.*8.*9.*Group two.*12.*13/s);
  assert.doesNotMatch(mod.exports.incomplete,/<table/);
  assert.match(mod.exports.incomplete,/Line 2: 12 \/ 13 \/ 14/);
  assert.doesNotMatch(active,/unwanted hint|1\.3|Signal|Reason|Topic cheat sheet|possibility/);
  assert.match(wrong,/Topic cheat sheet/);
  assert.doesNotMatch(wrong,/Worked example|Choose a scale|Next step/);
  assert.match(wrong,/Second possibility.*First possibility.*Third possibility.*Fourth possibility/s);
  assert.match(blank,/Start with this clue/);
  assert.match(right,/Needs review \(1\)/);
  assert.match(right,/Your answer · Correct/);
});

test('a diagnosis and a summary work without a second case',()=>{
  const current=sample.replace('Signal','Case: Example').split('\n\nWorked example')[0];
  const lesson=parseLesson(current)!;
  assert.equal(lesson.title,'Example');
  assert.equal(parseSheet(lesson.sheet!)?.sections.length,1);
  assert.equal(parseSheet('Unexpected\ntext'),null);
});

import { reviewView } from '../services/writtenLesson.ts';
test('past scores and answer snapshots survive explanation updates, active and changed questions are excluded',()=>{
  const q={id:1,vignette:'patient',leadIn:'task',options:{A:'a',B:'b',C:'c',D:'d'},correctAnswer:'C',metadata:{itemId:'item'},explanation:'old'};
  const changed={...q,explanation:sample};
  const attempt={status:'completed',questions:[q],score:1,answers:{1:'C'},flaggedQuestions:[1]};
  const bank={questions:[changed],contentRevision:2};
  const project={activeExam:attempt,examHistory:[attempt],savedExams:[bank]};
  const view=(overrides:object={})=>reviewView({...project,...overrides} as any);
  assert.equal(view().activeExam.questions[0].explanation,sample);
  assert.equal(view().examHistory[0].questions[0].explanation,sample);
  assert.equal(view().examHistory[0].answers,attempt.answers);
  assert.equal(q.explanation,'old');
  assert.equal(view({activeExam:{...attempt,status:'active'}}).activeExam.questions[0],q);
  assert.equal(view({savedExams:[bank,bank]}).examHistory[0].questions[0],q);
  for (const edit of [{vignette:'different'},{leadIn:'new task'},{correctAnswer:'D'},{options:{...q.options,B:'changed'}}]) {
    assert.equal(view({savedExams:[{...bank,questions:[{...changed,...edit}]}]}).examHistory[0].questions[0],q);
  }
});
