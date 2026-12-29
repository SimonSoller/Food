process.env.TZ = 'Europe/Berlin';
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyChecks, checkDue, confirmReview, needsCheck, snapshot, undoReview } from '../check.js';

const at = (text) => Date.parse(`${text}+01:00`);
const NOW = at('2027-01-05T19:00:00');
const item = (grams, extra) => ({ name: 'Testbrei', grams, kcal100: 100, protein100: 5, carbs100: 10, fat100: 2, from: 'ai', ...extra });
const meal = (id, extra) => ({
  id, at: '2027-01-05T12:00:00+01:00', source: 'text', input: 'brei', name: 'Brei', portion: 1, items: [item(100)],
  assumption: '', state: 'estimated', byHand: false, favorite: false, photo: null, ...extra,
});
const due = (extra) => checkDue({ meals: [meal('a')], now: NOW, checks: [], job: null, lastChange: null, ...extra })
  ?.map((m) => m.id) ?? null;

test('needsCheck: only rough estimates of the last 7 days', () => {
  assert.ok(needsCheck(meal('a'), NOW));
  assert.ok(needsCheck(meal('a', { items: [], photo: 'p' }), NOW));
  for (const extra of [{ state: 'waiting' }, { state: 'checked' }, { byHand: true }, { exact: true }, { source: 'hand' },
    { source: 'prepared' }, { items: [] }]) assert.equal(needsCheck(meal('a', extra), NOW), false);
  const old = meal('a', { at: '2026-12-29T19:00:00+01:00' });
  assert.ok(needsCheck(old, NOW));
  assert.equal(needsCheck(old, NOW + 1), false);
});

test('evening: from 19:00, after 10 quiet minutes or when leaving', () => {
  assert.deepEqual(due(), ['a']);
  assert.equal(due({ now: NOW - 1 }), null);
  assert.equal(due({ lastChange: NOW - 599_999 }), null);
  assert.deepEqual(due({ lastChange: NOW - 600_000 }), ['a']);
  assert.deepEqual(due({ lastChange: NOW, leaving: true }), ['a']);
  assert.equal(due({ meals: [] }), null);
});

test('leaving: only meals without picture', () => {
  const meals = [meal('a'), meal('b', { photo: 'p' })];
  assert.deepEqual(due({ meals, leaving: true }), ['a']);
  assert.equal(due({ meals: [meals[1]], leaving: true }), null);
  assert.equal(due({ meals }).length, 2);
});

test('morning: only earlier days, once a day', () => {
  const now = at('2027-01-06T07:30:00');
  const meals = [meal('a'), meal('b', { at: '2027-01-06T07:00:00+01:00' })];
  assert.deepEqual(due({ meals, now, lastChange: now }), ['a']);
  assert.equal(due({ meals, now, checks: [at('2027-01-06T00:10:00')] }), null);
  assert.deepEqual(due({ meals, now, checks: [at('2027-01-05T19:30:00')] }), ['a']);
  assert.equal(due({ meals: [meals[1]], now }), null);
});

test('at most two checks per quota day, none while one runs', () => {
  // The quota day of the evening began at 9:00 local time.
  assert.deepEqual(due({ checks: [at('2027-01-05T09:00:00')] }), ['a']);
  assert.equal(due({ checks: [at('2027-01-05T09:00:00'), at('2027-01-05T10:00:00')] }), null);
  assert.deepEqual(due({ checks: [at('2027-01-05T08:59:00'), at('2027-01-05T10:00:00')] }), ['a']);
  assert.equal(due({ job: { kind: 'check' } }), null);
});

test('at most 15 meals, newest first', () => {
  const meals = Array.from({ length: 17 }, (_, i) => meal(`m${i}`, { at: `2027-01-05T${String(i).padStart(2, '0')}:00:00+01:00` }));
  const ids = due({ meals });
  assert.equal(ids.length, 15);
  assert.equal(ids[0], 'm16');
  assert.equal(ids[14], 'm2');
});

const same = (raw) => ({ ...raw, from: 'ai' });
const apply = (grams, meals = [meal('a')], sent = snapshot(meals), extra) => applyChecks(meals, sent,
  [{ ref: 1, items: [item(grams, extra)], reason: 'mehr angenommen' }], same);

test('below 15 percent silently, from 15 percent visibly', () => {
  for (const grams of [86, 100, 114]) {
    const result = apply(grams);
    assert.deepEqual([result.silent, result.visible], [1, 0]);
    assert.equal(result.updates[0].state, 'checked');
    assert.equal(result.updates[0].review, undefined);
    assert.equal(result.updates[0].items[0].grams, grams);
  }
  for (const grams of [85, 115]) {
    const result = apply(grams);
    assert.deepEqual([result.silent, result.visible], [0, 1]);
    assert.deepEqual(result.updates[0].review,
      { before: { name: 'Brei', items: [item(100)], portion: 1, assumption: '' }, reason: 'mehr angenommen' });
    assert.equal(result.updates[0].assumption, 'mehr angenommen');
  }
});

test('zero calories before does not divide', () => {
  const water = [meal('a', { items: [item(200, { kcal100: 0, protein100: 0 })] })];
  assert.equal(apply(200, water, snapshot(water), { kcal100: 0 }).silent, 1);
  assert.equal(apply(200, water).visible, 1);
  const unseen = [meal('a', { items: [], photo: 'p' })];
  assert.equal(apply(100, unseen).visible, 1);
});

test('skips what is unknown, deleted, changed, by hand or unusable', () => {
  const meals = [meal('a')];
  const sent = snapshot(meals);
  const none = { updates: [], silent: 0, visible: 0 };
  assert.deepEqual(apply(100, [], sent), none);
  for (const extra of [{ name: 'Anders' }, { input: 'anders' }, { portion: 2 }, { items: [item(101)] }, { byHand: true },
    { state: 'checked' }]) assert.deepEqual(apply(100, [meal('a', extra)], sent), none);
  assert.deepEqual(applyChecks(meals, sent, [{ ref: 2, items: [item(100)], reason: '' }], same), none);
  assert.deepEqual(apply(100, meals, sent, { unsure: true }), none);
});

test('the assumption stays on a silent change', () => {
  const meals = [meal('a', { assumption: 'eine Schale' })];
  assert.equal(apply(100, meals).updates[0].assumption, 'eine Schale');
});

test('undo and confirm', () => {
  const original = meal('a', { assumption: 'eine Schale' });
  const [checked] = apply(200, [original]).updates;
  const undone = undoReview(checked);
  assert.deepEqual(undone.items, original.items);
  assert.equal(undone.assumption, 'eine Schale');
  assert.equal(undone.byHand, true);
  assert.equal(undone.review, undefined);
  assert.equal(needsCheck(undone, NOW), false);
  const kept = confirmReview(checked);
  assert.equal(kept.items[0].grams, 200);
  assert.equal(kept.review, undefined);
  assert.ok(checked.review);
  assert.equal(undoReview(original), original);
});
