import test from 'node:test';
import assert from 'node:assert/strict';
import {quoteBoundary} from '../lib/quoteBoundary.ts';
import {extractMatchedPassage, renderSourceAnalysis, verifySourceAnalysis, sourceAnalysisError} from '../lib/server/sourceAnalysis.ts';
const files=[{name:'Synthetic reference p7.txt',content:'An image table lists blue\n  and green objects. The red object is absent.'}];
const result={finding:'partial',evidence:[{fileId:0,quote:'An image table lists blue and green objects.'}],analysis:'This supports only part of the proposed answer.'};

test('source evidence accepts whitespace differences but rejects invented text and files',()=>{
  const text=renderSourceAnalysis(result,files);
  assert.match(text,/Partial support found/);assert.match(text,/Synthetic reference p7/);
  assert.throws(()=>renderSourceAnalysis({...result,evidence:[{fileId:0,quote:'An image table lists blue and purple objects.'}]},files),/could not be matched/);
  assert.throws(()=>renderSourceAnalysis({...result,evidence:[{fileId:1,quote:result.evidence[0].quote}]},files),/could not be matched/);
  assert.throws(()=>renderSourceAnalysis({...result,evidence:[]},files),/no supporting quotations/);
});

test('quoteBoundary and extractMatchedPassage reject edge splits inside numbers, signs and comparators, scan later matches, and preserve negation in containing sentence',()=>{
  // Shared boundary function checks
  assert.equal(quoteBoundary('Give 10.5 mg/kg once daily', 6, 26), false); // "0.5 mg/kg once daily" inside "10.5"
  assert.equal(quoteBoundary('Give 0.5 mg/kg once daily', 6, 25), false); // ".5 mg/kg once daily" inside "0.5"
  assert.equal(quoteBoundary('Maximum daily dose is 50 mg total', 0, 23), false); // "...is 5" inside "50"
  assert.equal(quoteBoundary('Height is -2 SD below the mean', 11, 30), false); // "2 SD..." inside "-2 SD..."
  assert.equal(quoteBoundary('Acidosis when pH < 7.30 on blood gas', 19, 36), false); // "7.30..." inside "< 7.30..."
  assert.equal(quoteBoundary('Target pH <= 7.30 on blood gas', 11, 30), false); // "= 7.30..." inside "<= 7.30..."
  assert.equal(quoteBoundary('Maximum dose is 50 mg/kg/day total', 16, 24), false); // "50 mg/kg" inside "50 mg/kg/day"
  assert.equal(quoteBoundary('Give 0.5 mg/kg once daily', 5, 25), true);

  // 1. Left-edge digit split ("0.5" inside "10.5") rejected
  assert.equal(extractMatchedPassage('Adult dose is 10.5 mg/kg once daily.', '0.5 mg/kg once daily'), null);
  // Scans past invalid earlier occurrence ("10.5") to find valid later occurrence ("0.5")
  assert.equal(
    extractMatchedPassage('Adult dose is 10.5 mg/kg once daily. Infant dose is 0.5 mg/kg once daily.', '0.5 mg/kg once daily'),
    'Infant dose is 0.5 mg/kg once daily.',
  );

  // 2. Right-edge digit or slash-unit split ("5" inside "50", "50 mg/kg" inside "50 mg/kg/day") rejected
  assert.equal(extractMatchedPassage('Maximum daily dose is 50 mg total.', 'Maximum daily dose is 5'), null);
  assert.equal(extractMatchedPassage('Maximum daily dose is 50 mg/kg/day.', 'Maximum daily dose is 50 mg/kg'), null);

  // 3. Left-edge sign/comparator split ("2 SD" inside "-2 SD", "7.30" inside "< 7.30") rejected
  assert.equal(extractMatchedPassage('Growth faltering is -2 SD below the mean.', '2 SD below the mean'), null);
  assert.equal(extractMatchedPassage('Severe acidosis when pH < 7.30 on venous gas.', '7.30 on venous gas'), null);

  // 4. Dropped leading negation expands to the containing sentence (across inline abbreviations)
  // without pulling adjacent sentences or unrelated unbroken table rows.
  assert.equal(
    extractMatchedPassage('Fever care. Do not give aspirin to children with viral fever. Give acetaminophen instead.', 'give aspirin to children with viral fever'),
    'Do not give aspirin to children with viral fever.',
  );
  assert.equal(
    extractMatchedPassage('Fluid orders. Do not give i.v. potassium before urine output is confirmed. Check labs.', 'potassium before urine output is confirmed'),
    'Do not give i.v. potassium before urine output is confirmed.',
  );
  assert.equal(
    extractMatchedPassage('General guidance\n- Do not give aspirin to children with viral fever\n- Give acetaminophen instead', 'give aspirin to children with viral fever'),
    '- Do not give aspirin to children with viral fever',
  );
  const longUnbrokenTable = `${'Row alpha cell data '.repeat(12)}Target dose 20 mg/kg oral once${' Row beta cell data'.repeat(12)}`;
  assert.equal(
    extractMatchedPassage(longUnbrokenTable, 'Target dose 20 mg/kg oral once'),
    'Target dose 20 mg/kg oral once',
  );
});

test('quote matching folds only typography, returns exact file passage, and strictly rejects numeric or comparator changes',()=>{
  const clinicalFiles=[{
    name:'Clinical guide.txt',
    content:'The child’s dose is 0.5 mg/kg when pH < 7.30, z-score -2 SD, range 10–20 mg/kg, hypo\u00ADnatremia with 10² cells/L.',
  }];
  // Straight apostrophe, ASCII hyphen in range, and absent soft hyphen match and return the EXACT file slice.
  const matched=verifySourceAnalysis({
    finding:'supported',
    evidence:[{fileId:0,quote:"The child's dose is 0.5 mg/kg when pH < 7.30, z-score -2 SD, range 10-20 mg/kg, hyponatremia"}],
    analysis:'Matches the guide.',
  },clinicalFiles);
  assert.equal(matched.evidence.length,1);
  assert.equal(matched.evidence[0].fileId,0);
  assert.equal(matched.finding,'supported');
  assert.equal(matched.analysis,'Matches the guide.');
  assert.ok(matched.evidence[0].quote.includes('child’s'));
  assert.ok(matched.evidence[0].quote.includes('10–20'));
  assert.ok(matched.text.includes('child’s'));

  // Digits, decimals, comparators, minus signs next to numbers, and superscripts must NOT fold.
  for(const altered of [
    "The child's dose is 5 mg/kg when pH < 7.30",
    "The child's dose is 0.5 mg/kg when pH > 7.30",
    "when pH < 7.30, z-score 2 SD, range 10-20 mg/kg",
    "hyponatremia with 102 cells/L.",
  ]){
    assert.throws(()=>verifySourceAnalysis({
      finding:'supported',
      evidence:[{fileId:0,quote:altered}],
      analysis:'Should fail.',
    },clinicalFiles),/could not be matched/,altered);
  }
});
test('no evidence found is bounded to supplied text and cannot assert the answer is wrong',()=>{
  const verified=verifySourceAnalysis({finding:'not_found',evidence:[],analysis:'The original book definitely has no evidence.'},files);
  assert.equal(verified.finding,'not_found');
  assert.deepEqual(verified.evidence,[]);
  assert.doesNotMatch(verified.analysis,/definitely/);
  assert.match(verified.text,/does not establish that the answer is wrong/);
  assert.match(verified.text,/image tables and diagrams/);
  assert.doesNotMatch(verified.text,/definitely/);
  assert.throws(()=>renderSourceAnalysis({...result,finding:'not_found'},files),/Inconsistent/);
});
test('source analysis preserves provider failures without inventing a context-size diagnosis or matching substrings of larger numbers',()=>{
  assert.equal(sourceAnalysisError({status:503}).status,503);
  assert.match(sourceAnalysisError({status:503}).error,/temporarily busy/);
  assert.equal(sourceAnalysisError({status:504,message:'DEADLINE_EXCEEDED'}).status,504);
  assert.equal(sourceAnalysisError({status:429}).status,429);
  assert.equal(sourceAnalysisError({status:404,message:'NOT_FOUND'}).status,404);
  assert.equal(sourceAnalysisError({status:402,message:'RESOURCE_EXHAUSTED'}).status,402);
  assert.equal(sourceAnalysisError({status:403}).status,403);
  assert.equal(sourceAnalysisError(new Error('invalid quote')).status,502);
  // Larger numbers like 1403 / 2404 must not false-match 403 / 404.
  assert.equal(sourceAnalysisError(new Error('Input used 1403 tokens and 2404 chars')).status,502);
});

test('analysis API checks model quotes, returns finding/analysis/evidence and model metadata, preserves 503/truncation and does not retry invisibly',async()=>{
 const {build}=await import('esbuild');const{createRequire}=await import('node:module');
 const env={...process.env},fetchBefore=globalThis.fetch,errorBefore=console.error,infoBefore=console.info;
 Object.assign(process.env,{VERCEL_ENV:'production',GEMINI_API_KEY:'synthetic-test-key',VITE_SUPABASE_URL:'https://synthetic.supabase.co',VITE_SUPABASE_ANON_KEY:'synthetic',AI_ALLOWED_USER_IDS:'synthetic-user'});delete process.env.DISABLE_AI;delete process.env.GOOGLE_VERTEX_CREDENTIALS_JSON;
 console.error=()=>{};console.info=()=>{};
 let calls=0;let scenario:'matched'|'invented'|'busy'|'truncated'|'blocked'='matched';
 globalThis.fetch=async(input,init)=>{
  const request=new Request(input,init);
  if(request.url.includes('/auth/v1/user'))return new Response(JSON.stringify({id:'synthetic-user',is_anonymous:false}),{headers:{'content-type':'application/json'}});
  calls++;const body=JSON.parse(await request.text());
  assert.ok(request.url.includes('/models/gemini-3.8-flash:generateContent'));
  assert.equal(body.generationConfig.temperature,undefined);
  assert.equal(body.generationConfig.thinkingConfig.thinkingLevel,'MEDIUM');
  assert.equal(body.generationConfig.responseMimeType,'application/json');
  assert.ok(body.generationConfig.responseSchema.properties.evidence);
  if(scenario==='busy')return new Response(JSON.stringify({error:{code:503,status:'UNAVAILABLE',message:'This model is currently experiencing high demand.'}}),{status:503,headers:{'content-type':'application/json'}});
  if(scenario==='truncated')return new Response(JSON.stringify({modelVersion:'gemini-3.8-flash-001',candidates:[{content:{role:'model',parts:[{text:'{"finding":"partial"'}]},finishReason:'MAX_TOKENS'}]}),{headers:{'content-type':'application/json'}});
  if(scenario==='blocked')return new Response(JSON.stringify({modelVersion:'gemini-3.8-flash-001',candidates:[{content:{role:'model',parts:[]},finishReason:'SAFETY'}]}),{headers:{'content-type':'application/json'}});
  const answer=scenario==='matched'?result:{...result,evidence:[{fileId:0,quote:'A completely invented passage in a real file.'}]};
  return new Response(JSON.stringify({modelVersion:'gemini-3.8-flash-001',candidates:[{content:{role:'model',parts:[{text:JSON.stringify(answer)}]},finishReason:'STOP'}]}),{headers:{'content-type':'application/json'}});
 };
 try {
  const bundle=await build({entryPoints:['api/analyze.ts'],bundle:true,platform:'node',format:'cjs',write:false,packages:'external'});
  const module={exports:{} as any};new Function('require','module','exports',bundle.outputFiles[0].text)(createRequire(import.meta.url),module,module.exports);
  for(const [name,expected]of[['matched',200],['invented',502],['busy',503],['truncated',502],['blocked',502]]as const){
   scenario=name;let status=0,payload:any;const previous=calls;
   await module.exports.default({method:'POST',headers:{authorization:'Bearer synthetic'},body:{question:{vignette:'Synthetic',leadIn:'Choose',correctAnswer:'A',options:{A:'One'}},files}},{status(n:number){status=n;return this;},json(v:any){payload=v;return this;}});
   assert.equal(status,expected);assert.equal(calls-previous,1);
   if(name==='matched'){
    assert.match(payload.text,/Matched passage/);
    assert.equal(payload.finding,'partial');
    assert.equal(payload.analysis,'This supports only part of the proposed answer.');
    assert.deepEqual(payload.evidence,[{fileId:0,quote:'An image table lists blue\n  and green objects.'}]);
    assert.equal(payload.model,'gemini-3.8-flash');
    assert.equal(payload.modelVersion,'gemini-3.8-flash-001');
   }
   if(name==='invented')assert.match(payload.error,/checked quotation/);
   if(name==='busy')assert.match(payload.error,/temporarily busy/);
   if(name==='truncated')assert.equal(payload.code,'truncated');
   if(name==='blocked')assert.equal(payload.code,'blocked');
  }
 }finally{
  globalThis.fetch=fetchBefore;console.error=errorBefore;console.info=infoBefore;
  for(const k of ['VERCEL_ENV','GEMINI_API_KEY','VITE_SUPABASE_URL','VITE_SUPABASE_ANON_KEY','AI_ALLOWED_USER_IDS','DISABLE_AI','GOOGLE_VERTEX_CREDENTIALS_JSON']){if(env[k]===undefined)delete process.env[k];else process.env[k]=env[k];}
 }
});
