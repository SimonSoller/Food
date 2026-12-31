import test from 'node:test';
import assert from 'node:assert/strict';
import { BASE, check, checkKey, drop, failureError, GeminiError, generate, isKey, LOST, race, start } from '../gemini.js';

const reply = (status, body) => new Response(typeof body === 'string' ? body : JSON.stringify(body), { status });
/** A fake fetch that answers the n-th call, noting every call. */
function google(...replies) {
  const calls = [];
  const fetch = async (url, init) => {
    calls.push({ url, init, body: init.body && JSON.parse(init.body) });
    const next = replies[Math.min(calls.length, replies.length) - 1];
    return typeof next === 'function' ? next(init) : reply(...next);
  };
  return { calls, fetch };
}
// The key only in its header, and never the header Google's CORS preflight refuses.
const clean = (calls) => {
  for (const { url, init } of calls) {
    assert.equal(init.headers['x-goog-api-key'], 'test-key');
    assert.doesNotMatch(url, /test-key/);
    assert.doesNotMatch(JSON.stringify([Object.keys(init.headers), init.body ?? '']), /api-revision|test-key/i);
  }
};
const hang = ({ signal }) => new Promise((_, fail) => signal.addEventListener('abort', () => fail(new Error())));
const lost = () => { throw new TypeError('test-key is no header'); };
const rejects = (promise, kind, requests) => assert.rejects(promise, (error) => {
  assert.ok(error instanceof GeminiError);
  assert.equal(error.kind, kind, error.message);
  assert.doesNotMatch(`${error.message} ${error.stack} ${JSON.stringify(error)}`, /test-key|secret prompt/);
  if (requests !== undefined) assert.equal(error.requests, requests);
  return true;
});

const string = { type: 'string' };
const SCHEMA = {
  type: 'object',
  properties: {
    name: string,
    dishes: {
      type: 'array',
      items: { type: 'object', properties: { steps: { type: 'array', items: string } }, required: ['steps'] },
    },
  },
  required: ['name'],
};
const task = { model: 'gemini-test', prompt: 'secret prompt', schema: SCHEMA };
const value = { name: 'Suppe' };
const TEXT = JSON.stringify(value);
const answered = [200, { candidates: [{ content: { parts: [{ text: 'hm', thought: true }, { text: TEXT }] } }] }];
const ask = (fetch, options, images) => generate('test-key', { ...task, images }, { fetch, ...options });

test('generate: the request without and with pictures, the schema in capitals down to array items', async () => {
  const { calls, fetch } = google(answered);
  assert.deepEqual(await ask(fetch), { value, requests: 1 });
  assert.deepEqual(await ask(fetch, {}, ['AAAA', 'BBBB']), { value, requests: 1 });
  clean(calls);
  const [{ url, init, body }, pictured] = calls;
  assert.equal(url, `${BASE}/models/gemini-test:generateContent`);
  assert.equal(init.method, 'POST');
  assert.deepEqual(body.contents, [{ role: 'user', parts: [{ text: 'secret prompt' }] }]);
  assert.deepEqual(pictured.body.contents[0].parts.slice(1), [
    { inlineData: { mimeType: 'image/jpeg', data: 'AAAA' } }, { inlineData: { mimeType: 'image/jpeg', data: 'BBBB' } },
  ]);
  const { generationConfig: config } = body;
  assert.equal(config.responseMimeType, 'application/json');
  assert.deepEqual(config.thinkingConfig, { thinkingLevel: 'LOW' });
  const dishes = config.responseSchema.properties.dishes;
  assert.deepEqual([config.responseSchema.type, dishes.type, dishes.items.type], ['OBJECT', 'ARRAY', 'OBJECT']);
  assert.deepEqual([dishes.items.properties.steps.type, dishes.items.properties.steps.items.type], ['ARRAY', 'STRING']);
  assert.deepEqual(dishes.items.required, ['steps']);
  assert.equal(SCHEMA.properties.dishes.items.type, 'object');
});

test('generate: once without the thinking level if that is refused, counting both', async () => {
  const refused = [400, { error: { message: 'Unknown name "thinkingConfig" test-key' } }];
  const { calls, fetch } = google(refused, answered);
  assert.deepEqual(await ask(fetch), { value, requests: 2 });
  assert.ok(!('thinkingConfig' in calls[1].body.generationConfig));
  assert.deepEqual(await ask(google(refused).fetch), { failure: { kind: 'busy', result: 'abgelehnt (400)' }, requests: 2 });
  await rejects(ask(google(refused, lost).fetch), 'offline', 1);
  await rejects(ask(google(refused, [403, {}]).fetch), 'key', 2);
  const other = google([400, { error: { message: 'bad image' } }]);
  assert.equal((await ask(other.fetch)).requests, 1);
  assert.equal(other.calls.length, 1);
});

test('generate: every way it can fail', async () => {
  for (const [status, kind, result] of [
    [503, 'overloaded', 'überlastet (503)'], [500, 'overloaded', 'überlastet (500)'],
    [429, 'quota', 'Tageskontingent aufgebraucht (429)'], [409, 'busy', 'abgelehnt (409)'],
  ]) {
    const got = await ask(google([status, { error: { message: 'test-key secret prompt' } }]).fetch);
    assert.deepEqual(got, { failure: { kind, result }, requests: 1 });
  }
  await rejects(ask(google([404, {}]).fetch), 'model', 1);
  await rejects(ask(google([401, {}]).fetch), 'key', 1);
  await rejects(ask(google([403, {}]).fetch), 'key', 1);
  await rejects(ask(google([400, { error: { details: [{ reason: 'API_KEY_INVALID' }] } }]).fetch), 'key', 1);
  await rejects(ask(google([400, { error: { status: 'FAILED_PRECONDITION' } }]).fetch), 'region', 1);
  await rejects(ask(google(lost).fetch), 'offline', 0);
  assert.deepEqual(await ask(google(hang).fetch, { timeout: 5 }), { failure: LOST, requests: 1 });
});

test('generate: an unusable answer', async () => {
  const text = (t, finishReason) => [200, { candidates: [{ finishReason, content: { parts: [{ text: t }] } }] }];
  for (const answer of [[200, {}], [200, 'oops'], text('no json'), text('[1]'), text('"x"'), text('null'), text('{"name":')]) {
    assert.equal((await ask(google(answer).fetch)).failure.kind, 'busy');
  }
  assert.equal((await ask(google(text('{', 'MAX_TOKENS')).fetch)).failure.result, 'Antwort unbrauchbar (max_tokens)');
  assert.deepEqual((await ask(google(text('```json\n' + TEXT + '\n```')).fetch)).value, value);
});

test('generate: aborted before and during the request', async () => {
  const controller = new AbortController();
  const dropped = google((init) => { controller.abort(); return Promise.reject(init.signal.reason); });
  await rejects(ask(dropped.fetch, { signal: controller.signal }), 'aborted', 1);
  await rejects(ask(dropped.fetch, { signal: controller.signal }), 'aborted', 0);
  assert.equal(dropped.calls.length, 1);
});

const begin = (fetch, options, images) => start('test-key', { ...task, images }, { fetch, ...options });

test('start: a background interaction without and with pictures', async () => {
  const { calls, fetch } = google([200, { id: 'v1_abc-DEF=', status: 'in_progress' }]);
  assert.deepEqual(await begin(fetch), { id: 'v1_abc-DEF=', requests: 1 });
  await begin(fetch, {}, ['AAAA']);
  clean(calls);
  const [{ url, init, body }, pictured] = calls;
  assert.deepEqual([url, init.method], [`${BASE}/interactions`, 'POST']);
  assert.deepEqual(body, {
    model: 'gemini-test', input: 'secret prompt', background: true,
    response_format: { type: 'text', mime_type: 'application/json', schema: SCHEMA },
    generation_config: { thinking_level: 'low', max_output_tokens: 32768 },
  });
  assert.deepEqual(pictured.body.input, [
    { type: 'text', text: 'secret prompt' }, { type: 'image', data: 'AAAA', mime_type: 'image/jpeg' },
  ]);
});

test('start: refused, without a usable id, or not to be had', async () => {
  for (const body of [{}, { id: '../models' }, { id: '..' }, { id: 'a/b' }, { id: 'a?key=1' }, 'oops']) {
    assert.equal((await begin(google([200, body]).fetch)).failure.kind, 'busy', JSON.stringify(body));
  }
  for (const [status, kind] of [[503, 'overloaded'], [429, 'quota'], [400, 'busy']]) {
    const got = await begin(google([status, {}]).fetch);
    assert.deepEqual([got.failure.kind, got.requests], [kind, 1]);
  }
  assert.deepEqual(await begin(google(hang).fetch, { timeout: 5 }), { failure: LOST, requests: 1 });
  await rejects(begin(google(lost).fetch), 'offline', 0);
  await rejects(begin(google([404, {}]).fetch), 'model', 1);
  await rejects(begin(google([403, {}]).fetch), 'key', 1);
  await rejects(begin(google([400, { error: { code: 'failed_precondition' } }]).fetch), 'region', 1);
});

const look = (fetch, options) => check('test-key', 'v1_abc', { fetch, ...options });
const half = [TEXT.slice(0, 5), TEXT.slice(5)].map((text) => ({ type: 'text', text }));
const STEPS = { steps: [{ type: 'thought', content: [{ type: 'text', text: 'hm' }] }, { type: 'model_output', content: half }] };
const OUTPUTS = { outputs: [{ type: 'thought', summary: 'hm' }, ...half] };

test('check: waiting, or done in both shapes of an interaction', async () => {
  for (const status of ['in_progress', 'queued', 'IN_PROGRESS']) {
    assert.deepEqual(await look(google([200, { status }]).fetch), { waiting: true });
  }
  for (const shape of [STEPS, OUTPUTS]) {
    const { calls, fetch } = google([200, { status: 'completed', ...shape }]);
    assert.deepEqual(await look(fetch), { value });
    assert.deepEqual([calls[0].url, calls[0].init.method], [`${BASE}/interactions/v1_abc`, 'GET']);
    clean(calls);
  }
  for (const status of [429, 500, 503]) assert.deepEqual(await look(google([status, {}]).fetch), { waiting: true });
  assert.deepEqual(await look(google(hang).fetch, { timeout: 5 }), { waiting: true });
});

test('check: failed, unusable or gone', async () => {
  for (const body of [
    { status: 'completed' }, { status: 'completed', steps: 'x' }, { status: 'completed', steps: [null, { type: 'model_output' }] },
    { status: 'completed', outputs: [null, { type: 'text', text: 'no json' }] }, { status: 'incomplete', ...STEPS },
    { status: 'CANCELLED' }, { status: 'requires_action' }, 'oops', { status: 'no, test-key' },
  ]) {
    const { failure } = await look(google([200, body]).fetch);
    assert.equal(failure.kind, 'busy', JSON.stringify(body));
    assert.doesNotMatch(failure.result, /test-key/);
  }
  for (const [code, kind] of [
    ['RESOURCE_EXHAUSTED', 'quota'], ['rate_limit_exceeded', 'quota'], ['too_many_requests', 'quota'],
    ['UNAVAILABLE', 'overloaded'], ['DEADLINE_EXCEEDED', 'overloaded'], ['INTERNAL', 'overloaded'], ['safety', 'busy'],
  ]) {
    const body = { status: 'failed', errors: [{ code, message: 'test-key at https://example.invalid' }] };
    const { failure } = await look(google([200, body]).fetch);
    assert.equal(failure.kind, kind, code);
    assert.ok(failure.result.endsWith(` (${code.toLowerCase()})`), failure.result);
    assert.doesNotMatch(failure.result, /test-key|https/);
  }
  assert.equal((await look(google([404, {}]).fetch)).failure.kind, 'lost');
  assert.equal((await look(google([400, {}]).fetch)).failure.result, 'abgelehnt (400)');
  await rejects(look(google(lost).fetch), 'offline', 0);
  await rejects(look(google([401, {}]).fetch), 'key');
  const none = google([200, {}]);
  await rejects(check('test-key', '../models', { fetch: none.fetch }), 'busy');
  assert.equal(none.calls.length, 0);
});

test('drop: cancels what runs, deletes, and never fails', async () => {
  const running = google([200, {}]);
  await drop('test-key', 'v1_abc', true, { fetch: running.fetch });
  assert.deepEqual(running.calls.map((c) => [c.init.method, c.url]),
    [['POST', `${BASE}/interactions/v1_abc/cancel`], ['DELETE', `${BASE}/interactions/v1_abc`]]);
  clean(running.calls);
  const done = google(lost);
  await drop('test-key', 'v1_abc', false, { fetch: done.fetch });
  assert.deepEqual(done.calls.map((c) => c.init.method), ['DELETE']);
  const none = google([200, {}]);
  await drop('test-key', '..', true, { fetch: none.fetch });
  assert.equal(none.calls.length, 0);
});

test('checkKey: one free listing', async () => {
  const { calls, fetch } = google([200, { models: [] }]);
  assert.equal(await checkKey('test-key', { fetch }), true);
  assert.equal(calls[0].url, `${BASE}/models?pageSize=1`);
  assert.equal(calls[0].init.method, 'GET');
  clean(calls);
  for (const [status, body, kind] of [
    [401, {}, 'key'], [400, { error: { details: [{ reason: 'API_KEY_INVALID' }] } }, 'key'], [503, {}, 'overloaded'],
    [429, {}, 'quota'], [404, {}, 'busy'], [200, 'oops', 'busy'],
  ]) await rejects(checkKey('test-key', { fetch: google([status, body]).fetch }), kind);
  await rejects(checkKey('test-key', { fetch: google(lost).fetch }), 'offline');
  await rejects(checkKey('test-key', { fetch: google(hang).fetch, timeout: 5 }), 'timeout');
});

test('failureError: the failure that helps most', () => {
  for (const [kinds, expected] of [
    [['busy', 'quota', 'lost', 'overloaded'], 'overloaded'], [['quota', 'lost'], 'timeout'], [['busy', 'quota'], 'quota'],
    [['busy'], 'busy'], [[], 'busy'],
  ]) assert.equal(failureError(kinds).kind, expected, `${kinds}`);
});

test('a key that no header takes is refused before any request', async () => {
  assert.ok(isKey('test-key_1.2'));
  for (const key of ['', 'test key', 'test-kéy', 'test\n']) {
    assert.ok(!isKey(key));
    const { calls, fetch } = google([200, {}]);
    await rejects(checkKey(key, { fetch }), 'key', 0);
    await rejects(generate(key, task, { fetch }), 'key', 0);
    assert.equal(calls.length, 0);
  }
});

test('generate: a recording goes after the pictures as WAV, and is waited for longer', async (t) => {
  const { calls, fetch } = google(answered);
  await generate('test-key', { ...task, images: ['AAAA'], audio: 'UklG' }, { fetch });
  assert.deepEqual(calls[0].body.contents[0].parts.slice(1), [
    { inlineData: { mimeType: 'image/jpeg', data: 'AAAA' } }, { inlineData: { mimeType: 'audio/wav', data: 'UklG' } },
  ]);
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const sent of [{ audio: 'UklG' }, { images: ['AAAA'] }]) {
    let over = false;
    const waiting = generate('test-key', { ...task, ...sent }, { fetch: google(hang).fetch })
      .then((result) => { over = true; return result; });
    t.mock.timers.tick(29_000);
    await new Promise((done) => setImmediate(done));
    assert.equal(over, false);
    t.mock.timers.tick(1000);
    assert.deepEqual(await waiting, { failure: LOST, requests: 1 });
  }
});

// Requests that are answered by hand: `say[0](outcome)`; `signals[0]` tells whether it was aborted.
function hand() {
  const say = [];
  const signals = [];
  const sent = [];
  const ask = (model, signal, index) => new Promise((done) => {
    sent.push(model);
    say[index] = done;
    signals[index] = signal;
  });
  return { say, signals, sent, ask };
}
const tick = () => new Promise((done) => setImmediate(done));
const good = { value: {} };
const busy = { failure: { kind: 'overloaded' } };
const THREE = ['a', 'b', 'a'];
const run = (h, options) => race(THREE, { after: 5000, ...options }, h.ask);

test('race: one more after each wait, the first usable answer wins and the others are aborted', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  const h = hand();
  const done = run(h);
  t.mock.timers.tick(4999);
  assert.deepEqual(h.sent, ['a']);
  t.mock.timers.tick(1);
  assert.deepEqual(h.sent, ['a', 'b']);
  t.mock.timers.tick(5000);
  assert.deepEqual(h.sent, THREE);
  t.mock.timers.tick(60_000);
  h.say[1](good);
  assert.deepEqual(await done, { winner: good, ended: [['b', good]] });
  assert.ok(h.signals[0].aborted && h.signals[2].aborted);
});

test('race: a failure of the last brings the next at once, one of an earlier one does not', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  let h = hand();
  let done = run(h);
  h.say[0](busy);
  await tick();
  assert.deepEqual(h.sent, ['a', 'b']);
  h.say[1](busy);
  await tick();
  assert.deepEqual(h.sent, THREE);
  h.say[2](busy);
  assert.deepEqual(await done, { winner: null, ended: [['a', busy], ['b', busy], ['a', busy]] });
  h = hand();
  done = run(h);
  t.mock.timers.tick(5000);
  h.say[0](busy);
  await tick();
  assert.deepEqual(h.sent, ['a', 'b']);
  t.mock.timers.tick(5000);
  assert.deepEqual(h.sent, THREE);
  h.say[1](good);
  assert.equal((await done).winner, good);
});

test('race: nothing follows where it cannot help, after nothing was sent, or after being dropped', async (t) => {
  t.mock.timers.enable({ apis: ['setTimeout'] });
  for (const first of [busy, null]) {
    const h = hand();
    const done = run(h, { instead: () => false });
    h.say[0](first);
    assert.equal((await done).winner, null);
    t.mock.timers.tick(5000);
    assert.deepEqual(h.sent, ['a']);
  }
  // The next one is not sent: the first is still waited for.
  let h = hand();
  let done = run(h);
  t.mock.timers.tick(5000);
  h.say[1](null);
  await tick();
  h.say[0](good);
  assert.equal((await done).winner, good);
  h = hand();
  const controller = new AbortController();
  done = run(h, { signal: controller.signal });
  controller.abort();
  assert.deepEqual(await done, { winner: null, ended: [] });
  t.mock.timers.tick(5000);
  assert.deepEqual(h.sent, ['a']);
  assert.ok(h.signals[0].aborted);
  assert.deepEqual(await race([], {}, h.ask), { winner: null, ended: [] });
});
