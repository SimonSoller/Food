import test from 'node:test';
import assert from 'node:assert/strict';
import {
  answered, drops, failed, gotId, ideasDue, looked, newJob, nextStep, reload, started, unsent,
} from '../jobs.js';
import { current, LIMITS, MODELS } from '../quota.js';

const { helium: HE, hydrogen: HY } = MODELS;
const T = Date.parse('2027-01-05T20:00:00Z');
const DAY = 86_400_000;
const online = { online: true };
const step = (job, counter, now) => nextStep(job, counter, now, online);
// Ideas: the only kind of job with a stand-in. What checks do is at the end.
const job = () => newJob('ideas', T);
const checking = (once) => ({ job: newJob('check', T, [{ id: 'm1', print: 'x' }], once), counter: current(null, T) });
const ask = (state, model, now) => started(state.job, state.counter, model, now);
const fail = (state, model, kind, now) => failed(state.job, state.counter, model, kind, now);
const fresh = () => ({ job: job(), counter: current(null, T) });

test('Helium first, Hydrogen after 3 minutes without an answer', () => {
  let s = fresh();
  assert.deepEqual(step(s.job, s.counter, T), { do: 'ask', model: HE });
  s = ask(s, HE, T);
  assert.equal(s.counter.helium, 1);
  s.job = gotId(s.job, HE, 'i1', T);
  assert.deepEqual(step(s.job, s.counter, T), { do: 'wait', until: T + 5000 });
  s.job = looked(s.job, [HE], T + 179_999);
  assert.deepEqual(step(s.job, s.counter, T + 179_999), { do: 'wait', until: T + 180_000 });
  assert.deepEqual(step(s.job, s.counter, T + 180_000), { do: 'ask', model: HY });
});

test('looks every 5 s for 2 minutes, then every 15 s', () => {
  let s = ask(fresh(), HE, T);
  s.job = gotId(s.job, HE, 'i1', T);
  assert.deepEqual(step(s.job, s.counter, T + 5000), { do: 'look', models: [HE] });
  s.job = looked(s.job, [HE], T + 119_999);
  assert.equal(step(s.job, s.counter, T + 119_999).until, T + 124_999);
  s.job = looked(s.job, [HE], T + 120_000);
  assert.equal(step(s.job, s.counter, T + 120_000).until, T + 135_000);
});

test('overloaded: the stand-in at once, a retry after 60 s, then no more', () => {
  let s = fail(ask(fresh(), HE, T), HE, 'overloaded', T);
  assert.deepEqual(step(s.job, s.counter, T), { do: 'ask', model: HY });
  s = fail(ask(s, HY, T), HY, 'overloaded', T);
  assert.deepEqual(step(s.job, s.counter, T), { do: 'wait', until: T + 60_000 });
  assert.deepEqual(step(s.job, s.counter, T + 60_000), { do: 'ask', model: HE });
  s = fail(ask(s, HE, T + 60_000), HE, 'overloaded', T + 60_000);
  assert.equal(s.job.requests.length, 3);
  assert.deepEqual(step(s.job, s.counter, T + DAY), { do: 'giveUp', why: 'failed' });
});

test('second retry of a model after 3 minutes', () => {
  let s = fresh();
  s.counter.empty = ['hydrogen'];
  s = fail(ask(s, HE, T), HE, 'lost', T);
  assert.equal(step(s.job, s.counter, T).until, T + 60_000);
  s = fail(ask(s, HE, T + 60_000), HE, 'lost', T + 60_000);
  assert.equal(step(s.job, s.counter, T + 60_000).until, T + 240_000);
});

test('a used up model is skipped, a quota failure ends it for the day', () => {
  let s = fresh();
  s.counter.helium = LIMITS.helium;
  assert.deepEqual(step(s.job, s.counter, T), { do: 'ask', model: HY });
  s = fail(ask(s, HY, T), HY, 'quota', T);
  assert.deepEqual(s.counter.empty, ['hydrogen']);
  assert.deepEqual(step(s.job, s.counter, T), { do: 'giveUp', why: 'quota' });
});

test('a 429 fetched on the next quota day leaves that day alone', () => {
  const next = T + DAY / 2;
  const s = fail(ask(fresh(), HE, T), HE, 'quota', next);
  assert.deepEqual(s.counter.empty, []);
});

test('an unusable answer is not asked for again, the other model may', () => {
  let s = fail(ask(fresh(), HE, T), HE, 'busy', T);
  s = fail(ask(s, HY, T), HY, 'busy', T);
  assert.deepEqual(step(s.job, s.counter, T), { do: 'giveUp', why: 'failed' });
});

test('fatal errors and age end the job', () => {
  for (const kind of ['key', 'region']) {
    const s = fail(ask(fresh(), HE, T), HE, kind, T);
    assert.deepEqual(step(s.job, s.counter, T), { do: 'giveUp', why: kind });
  }
  assert.equal(step(job(), null, T + DAY).do, 'ask');
  assert.deepEqual(step(job(), null, T + DAY + 1), { do: 'giveUp', why: 'expired' });
});

test('a model that is gone: the other stands in at once, both gone ends the job', () => {
  let s = fail(ask(fresh(), HE, T), HE, 'model', T);
  assert.deepEqual(s.counter.empty, []);
  assert.deepEqual(step(s.job, s.counter, T), { do: 'ask', model: HY });
  const gone = fail(ask(s, HY, T), HY, 'model', T);
  assert.deepEqual(step(gone.job, gone.counter, T), { do: 'giveUp', why: 'model' });
  s = fail(ask(s, HY, T), HY, 'overloaded', T);
  assert.deepEqual(step(s.job, s.counter, T + 60_000), { do: 'ask', model: HY });
  s.counter.empty = ['hydrogen'];
  assert.deepEqual(step(s.job, s.counter, T), { do: 'giveUp', why: 'quota' });
});

test('offline waits, and what never reached Google does not count', () => {
  assert.deepEqual(nextStep(job(), null, T, { online: false }), { do: 'wait', until: null });
  let s = ask(fresh(), HE, T);
  assert.deepEqual(step(s.job, s.counter, T), { do: 'wait', until: T + 180_000 });
  s = unsent(s.job, s.counter, HE, T);
  assert.deepEqual([s.job.requests.length, s.counter.helium], [0, 0]);
});

test('after a reload a request without number is lost and stays counted', () => {
  let s = ask(fresh(), HE, T);
  s.job = reload(s.job, T + 1000);
  assert.equal(s.job.requests[0].result, 'lost');
  assert.equal(s.counter.helium, 1);
  assert.deepEqual(step(s.job, s.counter, T + 1000), { do: 'ask', model: HY });
  let kept = ask(fresh(), HE, T);
  kept.job = reload(gotId(kept.job, HE, 'i1', T), T + 1000);
  assert.deepEqual(step(kept.job, kept.counter, T + 1000), { do: 'look', models: [HE] });
});

test('the winner: everything with a number is dropped', () => {
  let s = ask(fresh(), HE, T);
  s.job = gotId(s.job, HE, 'i1', T);
  s = ask(s, HY, T + 180_000);
  s.job = gotId(s.job, HY, 'i2', T + 180_000);
  const before = s.job;
  const won = answered(s.job, HY, T + 200_000);
  assert.deepEqual(drops(won), [{ id: 'i1', running: true }, { id: 'i2', running: false }]);
  assert.deepEqual(step(won, s.counter, T + 200_000), { do: 'giveUp', why: 'done' });
  assert.equal(before.requests[1].result, null);
});

test('worst case: never more than 3 requests per job nor above the daily limits', () => {
  for (const kind of ['overloaded', 'lost', 'busy', 'quota']) {
    let counter = null;
    let total = 0;
    for (let i = 0; i < 20; i += 1) {
      let s = { job: newJob('ideas', T), counter };
      let now = T;
      let next = step(s.job, s.counter, now);
      while (next.do !== 'giveUp') {
        if (next.do === 'ask') {
          s = fail(ask(s, next.model, now), next.model, kind, now);
          total += 1;
        } else now = next.until;
        next = step(s.job, s.counter, now);
      }
      assert.ok(s.job.requests.length <= 3);
      counter = s.counter;
    }
    assert.ok(counter.helium <= LIMITS.helium && counter.hydrogen <= LIMITS.hydrogen);
    assert.equal(total, counter.helium + counter.hydrogen);
  }
});

test('ideas: only when needed, once a quota day', () => {
  const state = { needed: true, lastIdeas: null, counter: null, now: T, job: null };
  assert.ok(ideasDue(state));
  assert.equal(ideasDue({ ...state, needed: false }), false);
  assert.equal(ideasDue({ ...state, job: newJob('ideas', T) }), false);
  // Midnight in Los Angeles is 08:00 UTC.
  assert.equal(ideasDue({ ...state, lastIdeas: Date.parse('2027-01-05T08:00:00Z') }), false);
  assert.ok(ideasDue({ ...state, lastIdeas: Date.parse('2027-01-05T07:59:59Z') }));
  assert.equal(ideasDue({ ...state, counter: { ...current(null, T), empty: ['helium', 'hydrogen'] } }), false);
});

test('a check is Helium only: three tries, no stand-in', () => {
  let s = checking();
  assert.deepEqual(step(s.job, s.counter, T), { do: 'ask', model: HE });
  s = ask(s, HE, T);
  s.job = gotId(s.job, HE, 'i1', T);
  s.job = looked(s.job, [HE], T + 180_000);
  assert.equal(step(s.job, s.counter, T + 180_000).do, 'wait');
  let now = T;
  s = checking();
  while (step(s.job, s.counter, now).do !== 'giveUp') {
    const next = step(s.job, s.counter, now);
    if (next.do === 'ask') {
      assert.equal(next.model, HE);
      s = fail(ask(s, HE, now), HE, 'overloaded', now);
    } else now = next.until;
  }
  assert.deepEqual([s.counter.helium, s.counter.hydrogen], [3, 0]);
  s = checking();
  s.counter.empty = ['helium'];
  assert.deepEqual(step(s.job, s.counter, T), { do: 'giveUp', why: 'quota' });
});

test('after an overload a check asks once only', () => {
  let s = checking(true);
  s = fail(ask(s, HE, T), HE, 'overloaded', T);
  assert.deepEqual(step(s.job, s.counter, T), { do: 'giveUp', why: 'failed' });
});

test('a check that the version before sent to Hydrogen still finishes, or is dropped cleanly', () => {
  let s = checking();
  s = fail(ask(s, HE, T), HE, 'overloaded', T);
  s = ask(s, HY, T);
  s.job = gotId(s.job, HY, 'i2', T);
  assert.deepEqual(step(s.job, s.counter, T + 5000), { do: 'look', models: [HY] });
  const won = answered(s.job, HY, T + 6000);
  assert.deepEqual(step(won, s.counter, T + 6000), { do: 'giveUp', why: 'done' });
  assert.deepEqual(drops(won), [{ id: 'i2', running: false }]);
  const lost = fail(s, HY, 'quota', T + 6000);
  assert.deepEqual(lost.counter.empty, ['hydrogen']);
  assert.deepEqual(step(lost.job, lost.counter, T + 6000), { do: 'wait', until: T + 60_000 });
});
