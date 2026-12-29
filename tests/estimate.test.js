import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  accepts, failed, MAX_TRIES, nextUp, phaseOf, RETRY_AFTER_MS, sending, wakeAt,
} from '../estimate.js';

const meal = (id, at, extra = {}) => ({
  id, at, input: id, photo: null, portion: 1, items: [], state: 'waiting', ...extra,
});
const A = meal('a', '2027-01-05T08:00:00+01:00');
const B = meal('b', '2027-01-05T12:00:00+01:00');
const NOW = 1_000_000;

test('the earliest waiting meal is asked first; estimated ones are not', () => {
  assert.equal(nextUp([B, A], {}, NOW), A);
  assert.equal(nextUp([{ ...A, state: 'estimated' }, B], {}, NOW), B);
  assert.equal(nextUp([{ ...A, state: 'estimated' }], { a: { redo: true } }, NOW).id, 'a');
});

test('after a request a meal is asked again after a minute at the earliest, three times at most', () => {
  let job = sending(undefined, NOW);
  assert.deepEqual(job, { tries: 1, at: NOW, error: null });
  assert.equal(nextUp([A], { a: job }, NOW + RETRY_AFTER_MS - 1), null);
  assert.equal(nextUp([A], { a: job }, NOW + RETRY_AFTER_MS), A);
  assert.equal(wakeAt([A], { a: job }), NOW + RETRY_AFTER_MS);
  for (let i = 1; i < MAX_TRIES; i += 1) job = failed(sending(job, NOW), 'overloaded');
  assert.equal(nextUp([A], { a: job }, NOW * 2), null);
  assert.equal(wakeAt([A], { a: job }), null);
});

test('no network, no quota and a refused key use up no try', () => {
  for (const error of ['offline', 'quota', 'fatal']) assert.equal(failed(sending(undefined, NOW), error).tries, 0);
  for (const error of ['overloaded', 'lost', 'busy']) assert.equal(failed(sending(undefined, NOW), error).tries, 1);
});

test('an answer is taken only into the meal as it was asked about', () => {
  const job = sending(undefined, NOW);
  assert.ok(accepts({ ...A, name: 'x', favorite: true, at: B.at }, A, job));
  assert.ok(!accepts(undefined, A, job), 'deleted');
  assert.ok(!accepts(A, A, undefined), 'dropped');
  assert.ok(!accepts({ ...A, state: 'estimated', items: [{}] }, A, job), 'changed by hand');
  assert.ok(!accepts({ ...A, input: 'other' }, A, job));
  const done = { ...A, state: 'estimated', items: [{ grams: 1 }] };
  assert.ok(accepts(done, done, { redo: true }));
  assert.ok(!accepts({ ...done, items: [{ grams: 2 }] }, done, { redo: true }));
});

test('what a meal is waiting for', () => {
  const now = { canAsk: true, online: true, free: true, blocked: false, running: false };
  assert.equal(phaseOf(A, undefined, now), 'estimating');
  assert.equal(phaseOf(A, { tries: 1, error: 'overloaded' }, now), 'retry');
  assert.equal(phaseOf(A, { tries: 3, error: 'busy' }, now), 'failed');
  assert.equal(phaseOf(A, undefined, { ...now, online: false }), 'offline');
  assert.equal(phaseOf(A, undefined, { ...now, free: false }), 'quota');
  assert.equal(phaseOf(A, undefined, { ...now, blocked: true }), 'blocked');
  assert.equal(phaseOf(A, undefined, { ...now, canAsk: false }), 'missing');
  assert.equal(phaseOf({ ...A, state: 'estimated' }, undefined, now), 'missing');
  assert.equal(phaseOf({ ...A, state: 'estimated', items: [{ unsure: true }] }, undefined, now), 'unsure');
  assert.equal(phaseOf({ ...A, state: 'estimated', items: [{}] }, undefined, now), null);
});
