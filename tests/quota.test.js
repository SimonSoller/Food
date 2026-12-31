import test from 'node:test';
import assert from 'node:assert/strict';
import {
  ALONE_TIMEOUT_MS, HEDGE_MS, LIMITS, MODELS, QUICK_ORDER, allowed, count, current, exhaust, inputOf, nextReset,
  pacificDay, quickModels, uncount,
} from '../quota.js';

process.env.TZ = 'Europe/Berlin';

const at = (iso) => Date.parse(iso);

test('limits and model names are the fixed ones of the plan', () => {
  assert.deepEqual(LIMITS, { flashLite: 18, helium: 12, hydrogen: 12 });
  assert.deepEqual(MODELS, { flashLite: 'gemini-3.5-flash-lite', helium: 'gemini-helium', hydrogen: 'gemini-4-hydrogen' });
});

test('the hour before 9:00 in Berlin still belongs to the day before', () => {
  assert.equal(pacificDay(at('2027-01-05T08:59:59+01:00')), '2027-01-04');
  assert.equal(pacificDay(at('2027-01-05T09:00:00+01:00')), '2027-01-05');
  assert.equal(nextReset(at('2027-01-05T08:30:00+01:00')), at('2027-01-05T09:00:00+01:00'));
  assert.equal(nextReset(at('2027-01-05T09:00:00+01:00')), at('2027-01-06T09:00:00+01:00'));
  // America has already changed the clocks, Europe not yet: the reset is at 8:00.
  assert.equal(nextReset(at('2027-03-20T12:00:00+01:00')), at('2027-03-21T08:00:00+01:00'));
});

test('the reset is midnight in Los Angeles across both clock changes and the new year', () => {
  const next = (from, expected) => assert.equal(new Date(nextReset(at(from))).toISOString(), new Date(expected).toISOString());
  next('2027-03-13T12:00:00-08:00', '2027-03-14T00:00:00-08:00');
  next('2027-03-14T00:00:00-08:00', '2027-03-15T00:00:00-07:00'); // 23 hours
  next('2027-03-14T12:00:00-07:00', '2027-03-15T00:00:00-07:00');
  next('2027-11-06T12:00:00-07:00', '2027-11-07T00:00:00-07:00');
  next('2027-11-07T00:00:00-07:00', '2027-11-08T00:00:00-08:00'); // 25 hours
  next('2027-11-07T23:59:59-08:00', '2027-11-08T00:00:00-08:00');
  next('2026-12-31T23:59:59-08:00', '2027-01-01T00:00:00-08:00');
});

test('a counter of another day starts again', () => {
  const now = at('2027-01-05T12:00:00+01:00');
  const fresh = { day: '2027-01-05', flashLite: 0, helium: 0, hydrogen: 0, empty: [] };
  assert.deepEqual(current(undefined, now), fresh);
  assert.deepEqual(current({ ...fresh, day: '2027-01-04', helium: 12, empty: ['helium'] }, now), fresh);
  const same = { ...fresh, helium: 3 };
  assert.equal(current(same, now), same);
});

test('every model stops at its own limit', () => {
  const now = at('2027-01-05T12:00:00+01:00');
  for (const [kind, limit] of Object.entries(LIMITS)) {
    let counter = null;
    for (let i = 0; i < limit; i += 1) {
      assert.ok(allowed(counter, kind, now));
      counter = count(counter, kind, now);
    }
    assert.equal(counter[kind], limit);
    assert.ok(!allowed(counter, kind, now));
    assert.ok(allowed(counter, kind, nextReset(now)));
  }
});

test('after a 429 the model waits for the reset, the others go on', () => {
  const now = at('2027-01-05T12:00:00+01:00');
  const before = Object.freeze(current(null, now));
  const after = exhaust(before, 'helium', now);
  assert.deepEqual(before.empty, []);
  assert.ok(!allowed(after, 'helium', now));
  assert.ok(allowed(after, 'hydrogen', now));
  assert.equal(exhaust(after, 'helium', now).empty.length, 1);
  assert.ok(allowed(after, 'helium', at('2027-01-06T09:00:00+01:00')));
  assert.equal(count(before, 'flashLite', now).flashLite, 1);
  assert.equal(before.flashLite, 0);
});

test('a request that never left is given back, on its own day only', () => {
  const counted = count(null, 'flashLite', Date.parse('2027-01-05T12:00:00Z'));
  assert.equal(uncount(counted, 'flashLite', counted.day).flashLite, 0);
  assert.equal(uncount(counted, 'flashLite', '2027-01-04').flashLite, 1);
});

const NOW = at('2027-01-05T12:00:00+01:00');

test('quick requests: Flash-Lite, then Hydrogen, then Flash-Lite again', () => {
  assert.deepEqual(QUICK_ORDER, ['flashLite', 'hydrogen', 'flashLite']);
  assert.deepEqual(HEDGE_MS, { text: 5000, picture: 12_000, audio: 12_000 });
  assert.ok(ALONE_TIMEOUT_MS < 60_000);
  assert.deepEqual(quickModels(null, NOW), QUICK_ORDER);
  assert.equal(inputOf({ images: [], audio: null }), 'text');
  assert.equal(inputOf({ images: ['x'] }), 'picture');
  assert.equal(inputOf({ images: ['x'], audio: 'y' }), 'audio');
});

test('a used up model leaves the other, asked once; both used up leave none', () => {
  assert.deepEqual(quickModels(exhaust(null, 'hydrogen', NOW), NOW), ['flashLite']);
  assert.deepEqual(quickModels(exhaust(null, 'flashLite', NOW), NOW), ['hydrogen']);
  assert.deepEqual(quickModels(exhaust(exhaust(null, 'flashLite', NOW), 'hydrogen', NOW), NOW), []);
  assert.deepEqual(quickModels({ ...current(null, NOW), hydrogen: LIMITS.hydrogen }, NOW), ['flashLite']);
});
