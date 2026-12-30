// Values read from a photographed pack, and what was collected but not entered yet.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { makeBackup, readBackup } from '../backup.js';
import { applyChecks, snapshot } from '../check.js';
import { createFoods } from '../foods.js';
import { resolveItem } from '../nutrition.js';
import { reportText, tableReport } from '../tablereport.js';
import { checkTask, mealTask, readMeal } from '../tasks.js';
import { DRAFT, tidied } from '../upkeep.js';
import { RATE, wavBase64, wavSeconds } from '../wav.js';

const foods = createFoods([{ name: 'Testquark', aliases: [], kcal100: 70, protein100: 12, carbs100: 4, fat100: 0, units: { Becher: 250 } }]);
const sources = (extra) => ({ foods, own: new Map(), mine: new Map(), ...extra });
const raw = (fields) => ({
  name: 'Testquark', grams: 200, kcal100: 90, protein100: 11, carbs100: 5, fat100: 2, ...fields,
});

test('a pack beats an older correction and the table, but not the own food; the table still weighs', () => {
  const own = new Map([['testquark', { kcal100: 120, protein100: 9, carbs100: 1, fat100: 1 }]]);
  const item = resolveItem(raw({ label: true, count: 1, unit: 'Becher' }), sources({ own }));
  assert.deepEqual([item.from, item.kcal100, item.grams, 'label' in item], ['label', 90, 250, false]);
  assert.equal(resolveItem(raw(), sources({ own })).from, 'hand');
  assert.equal(resolveItem(raw(), sources()).from, 'table');
  const mine = new Map([['testquark', { name: 'Testquark', kcal100: 55, protein100: 10 }]]);
  assert.equal(resolveItem(raw({ label: true }), sources({ mine })).from, 'mine');
  // Values that cannot be true: as without a pack.
  assert.equal(resolveItem(raw({ label: true, kcal100: 20, protein100: 50 }), sources()).from, 'table');
  assert.equal(resolveItem(raw({ label: true, kcal100: null }), sources()).from, 'table');
});

test('only a request with pictures asks for „label“, and only then it is believed', () => {
  const plain = mealTask({ text: 'Skyr 200 g' });
  assert.doesNotMatch(plain.prompt + JSON.stringify(plain.schema), /label|Packungen/);
  assert.doesNotMatch(JSON.stringify(checkTask([{ ref: 1, name: 'x', input: 'x', items: [] }])), /label|Packungen/);
  const pictured = mealTask({ text: 'Skyr 200 g', images: ['abc'] });
  assert.match(pictured.prompt, /Packungen:\n- Mehrere Bilder/);
  assert.ok(pictured.schema.properties.items.items.required.includes('label'));
  const checked = checkTask([{ ref: 1, name: 'x', input: 'x', items: [], images: ['abc'] }]);
  assert.match(checked.prompt, /Packungen:/);
  assert.ok(checked.schema.properties.checks.items.properties.items.items.required.includes('label'));
  const answer = { name: 'x', assumption: '', items: [raw({ label: true })] };
  assert.equal(readMeal(answer).items[0].label, undefined);
  assert.equal(readMeal(answer, { pictured: true }).items[0].label, true);
});

const meal = (items) => ({
  id: 'm1', at: '2027-01-05T12:00:00+01:00', source: 'photo', input: '', name: 'Foto', portion: 1, items, assumption: '',
  state: 'estimated', byHand: false, favorite: false, photo: 'p1',
});
const resolve = (entry) => resolveItem(entry, sources());
const checkOf = (items, sent, entry) => applyChecks([items], sent, [{ ref: 1, items: [entry], reason: '' }], resolve)
  .updates[0].items[0];

test('the check reads packs only where pictures went along, and keeps what was read before', () => {
  const quick = meal([resolve(raw())]);
  const seen = snapshot([quick]).map((was) => ({ ...was, seen: true }));
  assert.equal(checkOf(quick, seen, raw({ label: true })).from, 'label');
  assert.equal(checkOf(quick, snapshot([quick]), raw({ label: true })).from, 'table');
  const packed = meal([resolve(raw({ label: true }))]);
  const kept = checkOf(packed, snapshot([packed]), raw({ kcal100: 70, grams: 300 }));
  assert.deepEqual([kept.from, kept.kcal100, kept.grams], ['label', 90, 300]);
});

test('„label“ is in a backup, and „Tabelle verbessern“ calls it the pack', () => {
  const item = { ...resolve(raw({ label: true })), name: 'Zaubercreme' };
  const file = makeBackup({ meals: [meal([item])], dishes: [], prepared: [], profile: {} }, new Date('2027-01-05'));
  assert.equal(readBackup(JSON.stringify(file)).data.meals[0].items[0].from, 'label');
  const report = reportText(tableReport({ meals: [meal([item])], corrections: [], foods, mine: [] }));
  assert.match(report, /Zaubercreme: 1×, 200 g je Portion, Packung: 90 kcal\/100 g/);
});

test('what is not entered yet is no meal’s picture, and goes after seven days', () => {
  const now = Date.parse('2027-01-10T12:00:00Z');
  const record = (id, days) => ({ id, at: now - days * 86_400_000, images: [] });
  const kept = [record(`${DRAFT}today`, 6), record(`${DRAFT}2027-01-01`, 7), record('p1', 0)]
    .filter((stored) => tidied(stored, {}, now));
  assert.deepEqual(kept.map(({ id }) => id), [`${DRAFT}today`]);
});

test('how long a recording is', () => {
  for (const samples of [RATE, RATE + 1, RATE * 7]) {
    assert.ok(Math.abs(wavSeconds(wavBase64(new Float32Array(samples))) - samples / RATE) < 0.001);
  }
});
