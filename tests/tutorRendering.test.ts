import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {test} from 'node:test';
import {build} from 'esbuild';

test('tutor formats headings, lists and tables without changing ranges or embedding unsafe content',async()=>{
  const sample=[
    '## Key finding','', 'A **bold label** followed by *normal detail*.','',
    '1. First step','   - Nested item','2. Second step','',
    '| Group | Volume |','| --- | --- |','| Example | 5~10 mL/kg, then 20~30 mL/kg |','',
    '[Safe](https://example.org/guide) [Unsafe](javascript:alert) ![Image](https://example.org/pixel)',
    '<script>alert(1)</script>'
  ].join('\n');
  const bundle=await build({
    stdin:{contents:[
      "import React from 'react';",
      "import {renderToStaticMarkup} from 'react-dom/server';",
      "import AssistantText from './components/AssistantText.tsx';",
      'export const html=renderToStaticMarkup(<AssistantText text={'+JSON.stringify(sample)+'} />);'
    ].join('\n'),resolveDir:process.cwd(),loader:'tsx'},
    platform:'node',format:'cjs',bundle:true,write:false,external:['react','react-dom/server']
  });
  const mod={exports:{} as {html:string}};
  new Function('require','module','exports',bundle.outputFiles[0].text)(createRequire(import.meta.url),mod,mod.exports);
  const html=mod.exports.html;
  assert.match(html,/<h2>Key finding<\/h2>/);
  assert.match(html,/<strong>bold label<\/strong> followed by <em>normal detail<\/em>/);
  assert.match(html,/<ol>.*<ul>.*Nested item.*<\/ul>.*<\/ol>/s);
  assert.match(html,/<table>.*5~10 mL\/kg, then 20~30 mL\/kg.*<\/table>/s);
  assert.match(html,/href="https:\/\/example.org\/guide"/);
  assert.doesNotMatch(html,/<del>|<img|<script|javascript:|example.org\/pixel|## Key/);
});
