import test from 'node:test';
import assert from 'node:assert/strict';
import { build } from 'esbuild';
import { createRequire } from 'node:module';
import {
  checkCompletionStatus,
  isKnownClientErrorTurn,
  prepareChatContents,
  tutorChatError,
} from '../lib/server/tutorChat.ts';

test('prepareChatContents folds leading Deep Dive into the first user turn and drops legacy client error pairs', () => {
  const deepDive = '**Supporting passage found**\n**Source:** Guide.txt\n**Matched passage:** Give epinephrine first.';
  const contents = prepareChatContents(
    [
      { role: 'assistant', text: deepDive },
      { role: 'user', text: 'Why not antihistamines first?' },
      { role: 'assistant', text: 'Error: Rate limit exceeded. Please wait a moment and try again.' },
      { role: 'user', text: 'Try again please' },
      { role: 'assistant', text: 'AI access is unavailable; use the source documents or external AI packet.' },
      { role: 'user', text: 'Explain the mechanism.' },
      { role: 'assistant', text: 'Anaphylaxis involves mast-cell mediator release.' },
    ],
    'Compare options A and B.',
  );

  assert.equal(contents[0].role, 'user');
  assert.match(contents[0].parts[0].text, /Earlier AI source analysis shown before this chat/);
  assert.match(contents[0].parts[0].text, /Give epinephrine first\./);
  assert.match(contents[0].parts[0].text, /Explain the mechanism\./);
  assert.deepEqual(contents.slice(1), [
    { role: 'model', parts: [{ text: 'Anaphylaxis involves mast-cell mediator release.' }] },
    { role: 'user', parts: [{ text: 'Compare options A and B.' }] },
  ]);
  assert.equal(isKnownClientErrorTurn('Error: Could not get a response. Please try again.'), true);
  assert.equal(isKnownClientErrorTurn('AI access is unavailable; your source files remain in this project.'), true);
  assert.equal(isKnownClientErrorTurn('In statistics, a Type I error is a false positive.'), false);
});

test('checkCompletionStatus rejects truncated, blocked and empty responses with clear retryable errors', () => {
  assert.equal(checkCompletionStatus({ text: 'Valid reply', candidates: [{ finishReason: 'STOP' }] }, 'chat'), null);

  const truncated = checkCompletionStatus({ text: 'Half an ans', candidates: [{ finishReason: 'MAX_TOKENS' }] }, 'chat');
  assert.equal(truncated?.status, 502);
  assert.equal(truncated?.code, 'truncated');

  const safety = checkCompletionStatus({ text: '', candidates: [{ finishReason: 'SAFETY' }] }, 'chat');
  assert.equal(safety?.status, 502);
  assert.equal(safety?.code, 'blocked');

  const promptBlocked = checkCompletionStatus({ text: '', promptFeedback: { blockReason: 'SAFETY' } }, 'analyze');
  assert.equal(promptBlocked?.status, 502);
  assert.equal(promptBlocked?.code, 'blocked');

  const empty = checkCompletionStatus({ text: '   ', candidates: [{ finishReason: 'STOP' }] }, 'chat');
  assert.equal(empty?.status, 502);
  assert.equal(empty?.code, 'empty_response');

  for (const reason of ['OTHER', 'LANGUAGE', 'MALFORMED_FUNCTION_CALL']) {
    const res = checkCompletionStatus({ text: 'Partial answer', candidates: [{ finishReason: reason }] }, 'chat');
    assert.equal(res?.status, 502, reason);
    assert.equal(res?.code, 'incomplete', reason);
  }
});

test('tutorChatError classifies 402, 403, 404, 429, 503, 504 and 400 cleanly without matching larger numbers', () => {
  assert.equal(tutorChatError({ status: 402 }).status, 402);
  assert.equal(tutorChatError({ status: 403 }).status, 403);
  assert.equal(tutorChatError({ status: 404, message: 'NOT_FOUND' }).status, 404);
  assert.equal(tutorChatError({ status: 429 }).status, 429);
  assert.equal(tutorChatError({ status: 503 }).status, 503);
  assert.equal(tutorChatError({ status: 504, message: 'DEADLINE_EXCEEDED' }).status, 504);
  assert.equal(tutorChatError({ status: 400, message: 'INVALID_ARGUMENT' }).status, 400);
  assert.equal(tutorChatError(new Error('Prompt had 1403 tokens and 2404 characters')).status, 500);
});

test('chat API uses MEDIUM thinking without deprecated temperature, preserves Markdown, folds Deep Dive, returns model metadata and logs safely', async () => {
  const savedEnv = { ...process.env };
  const fetchBefore = globalThis.fetch;
  const infoBefore = console.info;
  const errorBefore = console.error;
  const infoLogs: string[] = [];
  const errorLogs: string[] = [];
  console.info = (...args) => { infoLogs.push(args.map(String).join(' ')); };
  console.error = (...args) => { errorLogs.push(args.map(String).join(' ')); };

  Object.assign(process.env, {
    VERCEL_ENV: 'production',
    GEMINI_API_KEY: 'synthetic-test-key',
    VITE_SUPABASE_URL: 'https://synthetic.supabase.co',
    VITE_SUPABASE_ANON_KEY: 'synthetic',
  });
  delete process.env.DISABLE_AI;
  delete process.env.GOOGLE_VERTEX_CREDENTIALS_JSON;

  const sentBodies: any[] = [];
  let scenario: 'ok' | 'no_version' | 'truncated' | 'blocked' | 'not_found' | 'no_neon' = 'ok';
  const markdownReply = '## Diagnosis\n\n**Anaphylaxis** requires prompt **IM epinephrine**.\n\n- Treats hypotension\n- Opens airways';

  globalThis.fetch = async (input, init) => {
    const request = new Request(input, init);
    if (request.url.includes('/auth/v1/user')) {
      return new Response(JSON.stringify({ id: 'synthetic-user', is_anonymous: false }), {
        headers: { 'content-type': 'application/json' },
      });
    }
    const body = JSON.parse(await request.text());
    sentBodies.push({ url: request.url, body });

    if (scenario === 'no_neon' && request.url.includes('gemini-4-neon')) {
      return new Response(JSON.stringify({error:{code:403,status:'PERMISSION_DENIED',
        message:'This project does not have access to publisher model gemini-4-neon.'}}),
        {status:403,headers:{'content-type':'application/json'}});
    }
    if (scenario === 'not_found') {
      return new Response(JSON.stringify({ error: { code: 404, status: 'NOT_FOUND', message: 'SECRET_PROMPT_SHOULD_NOT_LOG model missing' } }), {
        status: 404,
        headers: { 'content-type': 'application/json' },
      });
    }
    if (scenario === 'truncated') {
      return new Response(JSON.stringify({
        modelVersion: 'gemini-4-neon-001',
        candidates: [{ content: { role: 'model', parts: [{ text: 'Partial' }] }, finishReason: 'MAX_TOKENS' }],
      }), { headers: { 'content-type': 'application/json' } });
    }
    if (scenario === 'blocked') {
      return new Response(JSON.stringify({
        modelVersion: 'gemini-4-neon-001',
        candidates: [{ content: { role: 'model', parts: [] }, finishReason: 'SAFETY' }],
      }), { headers: { 'content-type': 'application/json' } });
    }
    return new Response(JSON.stringify({
      ...(scenario === 'ok' ? { modelVersion: 'gemini-4-neon-001' } : {}),
      candidates: [{ content: { role: 'model', parts: [{ text: markdownReply }] }, finishReason: 'STOP' }],
      usageMetadata: {
        promptTokenCount: 120,
        cachedContentTokenCount: 40,
        candidatesTokenCount: 25,
        thoughtsTokenCount: 15,
        totalTokenCount: 160,
      },
    }), { headers: { 'content-type': 'application/json' } });
  };

  try {
    const bundle = await build({
      entryPoints: ['api/chat.ts'],
      bundle: true,
      platform: 'node',
      format: 'cjs',
      write: false,
      packages: 'external',
    });
    const module = { exports: {} as any };
    new Function('require', 'module', 'exports', bundle.outputFiles[0].text)(
      createRequire(import.meta.url),
      module,
      module.exports,
    );

    const callChat = async (body: unknown) => {
      let status = 0;
      let payload: any;
      await module.exports.default(
        { method: 'POST', headers: { authorization: 'Bearer synthetic' }, body },
        { status(n: number) { status = n; return this; }, json(v: any) { payload = v; return this; } },
      );
      return { status, payload };
    };

    const baseBody = {
      question: {
        vignette: 'PRIVATE_VIGNETTE_TOKEN',
        leadIn: 'What is next?',
        options: { A: 'One', B: 'Two', C: 'Three', D: 'Four' },
        correctAnswer: 'A',
        explanation: 'Brief explanation',
      },
      files: [{ name: 'Guide.txt', content: 'PRIVATE_FILE_TOKEN' }],
      history: [{ role: 'assistant', text: '**Supporting passage found**\nEarlier deep dive text.' }],
      userMessage: 'Why is A right?',
    };

    const okRes = await callChat(baseBody);
    assert.equal(okRes.status, 200);
    assert.equal(okRes.payload.text, markdownReply);
    assert.equal(okRes.payload.model, 'gemini-4-neon');
    assert.equal(okRes.payload.modelVersion, 'gemini-4-neon-001');

    const sent = sentBodies[0];
    assert.ok(sent.url.includes('/models/gemini-4-neon:generateContent'));
    assert.equal(sent.body.generationConfig.temperature, undefined);
    assert.equal(sent.body.generationConfig.thinkingConfig.thinkingLevel, 'MEDIUM');
    assert.equal(sent.body.contents[0].role, 'user');
    assert.equal(sent.body.contents.length, 1);
    const sysText = sent.body.systemInstruction.parts[0].text;
    assert.doesNotMatch(sysText, /Earlier deep dive text/);
    assert.match(sent.body.contents[0].parts[0].text, /Earlier AI source analysis/);
    assert.match(sent.body.contents[0].parts[0].text, /Earlier deep dive text/);
    assert.match(sent.body.contents[0].parts[0].text, /Why is A right\?/);

    scenario = 'no_version';
    const noVerRes = await callChat(baseBody);
    assert.equal(noVerRes.status, 200);
    assert.equal(noVerRes.payload.model, 'gemini-4-neon');
    assert.equal('modelVersion' in noVerRes.payload, false);

    scenario = 'no_neon';
    const before=sentBodies.length;
    const fallback=await callChat({...baseBody,model:'other-model'});
    assert.equal(fallback.status,200);
    assert.equal(fallback.payload.model,'gemini-4-hydrogen');
    assert.equal(sentBodies.length,before+2);
    assert.match(sentBodies[before].url,/gemini-4-neon:generateContent/);
    assert.match(sentBodies[before+1].url,/gemini-4-hydrogen:generateContent/);
    assert.deepEqual(sentBodies[before+1].body,sentBodies[before].body);
    scenario = 'truncated';
    const truncRes = await callChat(baseBody);
    assert.equal(truncRes.status, 502);
    assert.equal(truncRes.payload.code, 'truncated');

    scenario = 'blocked';
    const blockRes = await callChat(baseBody);
    assert.equal(blockRes.status, 502);
    assert.equal(blockRes.payload.code, 'blocked');

    scenario = 'not_found';
    const notFoundRes = await callChat(baseBody);
    assert.equal(notFoundRes.status, 404);
    assert.match(notFoundRes.payload.error, /model is unavailable/);

    const badBodyRes = await callChat(undefined);
    assert.equal(badBodyRes.status, 400);

    // Content-free logging check: no vignette, file content, or raw error message text leaked.
    const allLogs = [...infoLogs, ...errorLogs].join('\n');
    assert.doesNotMatch(allLogs, /PRIVATE_VIGNETTE_TOKEN|PRIVATE_FILE_TOKEN|SECRET_PROMPT_SHOULD_NOT_LOG/);
    assert.match(infoLogs[0], /"route":"api_key"/);
    assert.match(infoLogs[0], /"finishReason":"STOP"/);
  } finally {
    globalThis.fetch = fetchBefore;
    console.info = infoBefore;
    console.error = errorBefore;
    for (const k of ['VERCEL_ENV', 'GEMINI_API_KEY', 'VITE_SUPABASE_URL', 'VITE_SUPABASE_ANON_KEY', 'DISABLE_AI', 'GOOGLE_VERTEX_CREDENTIALS_JSON']) {
      if (savedEnv[k] === undefined) delete process.env[k];
      else process.env[k] = savedEnv[k];
    }
  }
});
