process.env.TZ = 'Europe/Berlin';
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyChecks, checkDue, checkOrder, checkState, confirmReview, needsCheck, originOf, OVERLOAD_PAUSE_MS, snapshot,
  undoReview } from '../check.js';
import { setPortion } from '../nutrition.js';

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

test('at once, but a change has to settle for 5 seconds', () => {
  assert.deepEqual(due(), ['a']);
  assert.equal(due({ lastChange: NOW - 4_999 }), null);
  assert.deepEqual(due({ lastChange: NOW - 5000 }), ['a']);
  assert.deepEqual(due({ lastChange: NOW, opened: true }), ['a']);
  assert.deepEqual(due({ lastChange: NOW, leaving: true }), ['a']);
  assert.equal(due({ meals: [] }), null);
  assert.equal(due({ job: { kind: 'check' } }), null);
});

test('any hour, today and earlier days alike', () => {
  const meals = [meal('a'), meal('b', { at: '2027-01-06T07:00:00+01:00' })];
  assert.deepEqual(due({ meals, now: at('2027-01-06T07:30:00') }), ['b', 'a']);
  // Changed on purpose: what has waited a day goes first.
  for (const time of ['12:00', '23:59']) {
    assert.deepEqual(due({ meals, now: at(`2027-01-06T${time}:00`) }), ['a', 'b']);
  }
});

test('leaving: only meals without picture', () => {
  const meals = [meal('a'), meal('b', { photo: 'p' })];
  assert.deepEqual(due({ meals, leaving: true }), ['a']);
  assert.equal(due({ meals: [meals[1]], leaving: true }), null);
  assert.equal(due({ meals }).length, 2);
});

// The reset is at 9:00 in Germany, at 8:00 in the weeks in which only America has changed its clocks.
const started = (times) => times.map((text) => Date.parse(text));
const ten = (day) => started(Array.from({ length: 10 }, (_, i) => `${day}T${10 + i}:00:00+01:00`));

test('at most ten checks per quota day', () => {
  const checks = ten('2027-01-05');
  assert.deepEqual(due({ checks: checks.slice(1) }), ['a']);
  assert.equal(due({ checks }), null);
  assert.equal(due({ checks, leaving: true }), null);
  // Those of the day before do not count: it ended at 9:00.
  assert.deepEqual(due({ checks: started(Array(10).fill('2027-01-05T08:59:00+01:00')) }), ['a']);
  assert.equal(due({ checks, now: at('2027-01-06T06:59:00') }), null);
});

test('in the last 2 hours before the reset the ten do not matter; after it they start again', () => {
  const meals = [meal('a', { at: '2027-01-05T23:00:00+01:00' })];
  const checks = ten('2027-01-05');
  assert.equal(due({ meals, checks, now: at('2027-01-06T06:59:59') }), null);
  assert.deepEqual(due({ meals, checks, now: at('2027-01-06T07:00:00') }), ['a']);
  assert.deepEqual(due({ meals, checks, now: at('2027-01-06T09:00:00') }), ['a']);
});

test('the reset follows summer and winter time', () => {
  for (const [day, offset, first] of [['2027-07-05', '+02:00', '07'], ['2027-03-20', '+01:00', '06'],
    ['2027-11-03', '+01:00', '06']]) {
    const reset = Number(first) + 2;
    const checks = started(Array(10).fill(`${day}T${first}:00:00${offset}`)).map((ms) => ms + 12 * 3_600_000);
    const next = new Date(Date.parse(`${day}T12:00:00Z`) + 86_400_000).toISOString().slice(0, 10);
    const meals = [meal('a', { at: `${day}T12:00:00${offset}` })];
    const when = (clock) => due({ meals, checks, now: Date.parse(`${next}T${clock}${offset}`) });
    assert.equal(when(`0${reset - 3}:59:00`), null, `${day} before`);
    assert.deepEqual(when(`0${reset - 2}:00:00`), ['a'], `${day} within`);
  }
});

test('no job while Helium may not be asked: Hydrogen does not check', () => {
  const counter = { day: '2027-01-05', flashLite: 0, helium: 11, hydrogen: 0, empty: [] };
  assert.deepEqual(due({ counter }), ['a']);
  assert.equal(due({ counter: { ...counter, helium: 12 } }), null);
  assert.equal(due({ counter: { ...counter, empty: ['helium'] } }), null);
  // Also in the last hours: the limit of the model stays.
  const full = { ...counter, helium: 12 };
  assert.equal(due({ counter: full, now: at('2027-01-06T08:00:00') }), null);
  assert.deepEqual(due({ counter: full, now: at('2027-01-06T09:00:00') }), ['a']);
});

test('after a check that found Google overloaded the next one waits two hours', () => {
  assert.equal(due({ overload: NOW - OVERLOAD_PAUSE_MS + 1, opened: true }), null);
  assert.deepEqual(due({ overload: NOW - OVERLOAD_PAUSE_MS }), ['a']);
});

test('the order of checking: what gains most first, newest among equals', () => {
  const big = [item(700)];
  const meals = [
    meal('small', { at: '2027-01-05T18:00:00+01:00' }),
    meal('big', { at: '2027-01-05T10:00:00+01:00', items: big }),
    meal('picture', { at: '2027-01-05T09:00:00+01:00', photo: 'p' }),
    meal('unsure', { at: '2027-01-05T08:00:00+01:00', items: [item(100, { unsure: true })] }),
    meal('only-picture', { at: '2027-01-05T07:00:00+01:00', items: [], photo: 'p' }),
    meal('small-older', { at: '2027-01-05T11:00:00+01:00' }),
  ];
  assert.deepEqual(checkOrder(meals, NOW).map((m) => m.id),
    ['only-picture', 'unsure', 'picture', 'big', 'small', 'small-older']);
  assert.equal(meals[0].id, 'small');
});

test('the order of checking: a meal that has waited a day goes before all newer ones, oldest first', () => {
  const meals = [
    meal('new-unsure', { items: [item(100, { unsure: true })] }),
    meal('old', { at: '2027-01-04T19:00:00+01:00' }),
    meal('older', { at: '2027-01-02T12:00:00+01:00' }),
  ];
  assert.deepEqual(checkOrder(meals, NOW).map((m) => m.id), ['older', 'old', 'new-unsure']);
  // More than fit into one check: the old ones are among them.
  const many = Array.from({ length: 20 }, (_, i) => meal(`n${i}`, { items: [item(900)], photo: 'p' }));
  assert.ok(due({ meals: [...many, meals[2]] }).includes('older'));
});

test('what was sent without a result waits an hour, unless the meal changed', () => {
  const tried = snapshot([meal('a')]).map((was) => ({ ...was, at: NOW }));
  assert.equal(due({ tried }), null);
  assert.equal(due({ tried, now: NOW + 3_599_999, opened: true }), null);
  assert.deepEqual(due({ tried, now: NOW + 3_600_000 }), ['a']);
  assert.deepEqual(due({ tried, meals: [meal('a', { portion: 2 })] }), ['a']);
  assert.deepEqual(due({ tried, meals: [meal('a'), meal('b')] }), ['b']);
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

test('the name follows the ingredients: only where they changed and nobody has named the meal', () => {
  const shake = item(300, { name: 'Proteinshake' });
  const two = (extra) => meal('a', { name: 'Shake und Kuchen', items: [shake, item(250, { name: 'Kirschkuchen', ...extra })] });
  const run = (before, items, name) => applyChecks([before], snapshot([before]), [{ ref: 1, name, items, reason: 'x' }], same)
    .updates[0];
  // Visibly: „Rückgängig“ brings the old name back.
  const visible = run(two(), [shake], 'Proteinshake, Kirschkuchen');
  assert.equal(visible.name, 'Proteinshake, Kirschkuchen');
  assert.equal(visible.review.before.name, 'Shake und Kuchen');
  assert.equal(undoReview(visible).name, 'Shake und Kuchen');
  // Silently, the same rule.
  const silent = run(two({ kcal100: 0 }), [shake], 'Proteinshake');
  assert.deepEqual([silent.name, silent.review], ['Proteinshake', undefined]);
  assert.equal(run({ ...two(), named: true }, [shake], 'Proteinshake').name, 'Shake und Kuchen');
  assert.equal(run(two(), [shake, item(400, { name: 'kirschkuchen' })], 'Anders').name, 'Shake und Kuchen');
  assert.equal(run(two(), [shake], '').name, 'Shake und Kuchen');
  assert.equal(run(two(), [shake], undefined).name, 'Shake und Kuchen');
});

test('what is said about the check of a meal never promises what will not happen', () => {
  const idle = { check: null, checks: [], gone: [] };
  const say = (extra, more) => checkState(meal('a', extra), { now: NOW, possible: true, background: idle, ...more });
  assert.equal(say(), 'due');
  assert.equal(say({ state: 'checked' }), 'checked');
  assert.equal(say({ state: 'checked', byHand: true }), 'changed');
  assert.equal(say({ byHand: true }), 'hand');
  for (const extra of [{ source: 'hand', byHand: true }, { source: 'prepared' }, { exact: true }, { state: 'waiting' }]) {
    assert.equal(say(extra), null);
  }
  assert.equal(say({ at: '2026-12-20T12:00:00+01:00' }), 'quick');
  assert.equal(say({}, { possible: false }), 'quick');
  // Changed on purpose: only Helium checks.
  assert.equal(say({}, { background: { ...idle, gone: ['gemini-helium'] } }), 'quick');
  assert.equal(say({}, { background: { ...idle, gone: ['gemini-4-hydrogen'] } }), 'due');
  // Asked right now, unless it has been changed since.
  const [was] = snapshot([meal('a')]);
  const check = { snapshot: [was], requests: [{ result: null }] };
  assert.equal(say({}, { background: { ...idle, check } }), 'running');
  assert.equal(say({ portion: 2 }, { background: { ...idle, check } }), 'due');
  assert.equal(say({}, { background: { ...idle, check: { snapshot: [was], requests: [] } } }), 'due');
  // Today's checks are used up.
  const used = { ...idle, checks: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((i) => NOW - i * 60_000) };
  assert.equal(say({}, { background: used }), 'later');
  assert.equal(say({ at: '2026-12-29T20:00:00+01:00' }, { background: used }), 'quick');
});

test('where the values of a meal come from', () => {
  const of = (extra) => originOf(meal('a', extra));
  assert.equal(of(), 'quick');
  assert.equal(of({ state: 'checked' }), 'checked');
  assert.equal(of({ byHand: true }), 'adjusted');
  assert.equal(of({ state: 'checked', byHand: true }), 'adjusted');
  // A name alone changes no value.
  assert.equal(of({ byHand: true, nameOnly: true }), 'quick');
  assert.equal(of({ state: 'checked', byHand: true, nameOnly: true }), 'checked');
  assert.equal(of({ source: 'hand', byHand: true }), 'hand');
  assert.equal(of({ source: 'prepared', state: 'checked' }), 'prepared');
  assert.equal(of({ source: 'prepared', byHand: true }), 'adjusted');
  assert.equal(of({ exact: true }), 'table');
  assert.equal(of({ state: 'waiting' }), null);
  assert.equal(of({ items: [] }), null);
  // Undone, or changed once more, a name alone is no longer alone.
  const [checked] = apply(200, [meal('a', { byHand: false })]).updates;
  assert.equal(originOf(undoReview({ ...checked, nameOnly: true })), 'adjusted');
  assert.equal(originOf(setPortion(meal('a', { byHand: true, nameOnly: true }), 2)), 'adjusted');
  assert.equal(needsCheck(meal('a', { byHand: true, nameOnly: true }), NOW), false, 'a name by hand still wins');
});
