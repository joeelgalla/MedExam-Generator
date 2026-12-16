import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtempSync,writeFileSync,symlinkSync,readFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';

test('emitted production AI handlers load without TypeScript source files',()=>{
  const root=resolve(fileURLToPath(new URL('..',import.meta.url)));
  const temp=mkdtempSync(join(tmpdir(),'medexam-server-build-'));
  const out=join(temp,'compiled');
  const config=join(temp,'tsconfig.json');
  writeFileSync(config,JSON.stringify({extends:join(root,'tsconfig.json'),compilerOptions:{noEmit:false,rootDir:root,outDir:out,types:[],jsx:'react-jsx'},include:[join(root,'api/generate.ts'),join(root,'api/chat.ts'),join(root,'api/analyze.ts'),join(root,'api/ocr.ts')],exclude:[]}));
  execFileSync(process.execPath,[join(root,'node_modules/typescript/bin/tsc'),'--project',config],{cwd:root,stdio:'pipe'});
  writeFileSync(join(out,'package.json'),JSON.stringify({type:'module'}));
  symlinkSync(join(root,'node_modules'),join(out,'node_modules'),'dir');
  assert.match(readFileSync(join(out,'lib/server/generationVerifier.js'),'utf8'),/generationEvidence\.js/);
  assert.match(readFileSync(join(out,'lib/server/sourceAnalysis.js'),'utf8'),/billingError\.js/);
  assert.match(readFileSync(join(out,'lib/server/sourceAnalysis.js'),'utf8'),/quoteBoundary\.js/);
  assert.match(readFileSync(join(out,'lib/server/tutorChat.js'),'utf8'),/billingError\.js/);
  const script="for(const route of ['generate','chat','analyze','ocr']){const {default:handler}=await import(`./api/${route}.js`);let status;let body;await handler({method:'GET'},{status(n){status=n;return this},json(v){body=v;return this}});if(status!==503||!body.error.includes('preview'))throw new Error(`${route} preview route did not load safely`);}console.log('compiled handlers loaded');";
  const result=execFileSync(process.execPath,['--input-type=module','-e',script],{cwd:out,encoding:'utf8',env:{...process.env,VERCEL_ENV:'preview'}});
  assert.match(result,/compiled handlers loaded/);
});
