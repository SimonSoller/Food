// The size of a portion estimated from the picture (`seen`), and what still wins over it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { makeBackup, readBackup } from '../backup.js';
import { applyChecks, snapshot } from '../check.js';
import { createFoods } from '../foods.js';
import { withUsual } from '../habits.js';
import { byName } from '../mine.js';
import { resolveItem, setItem } from '../nutrition.js';
import { checkTask, fryingOil, mealTask, readChecks, readMeal } from '../tasks.js';

const foods = createFoods([
  { name: 'Testpizza', aliases: [], kcal100: 250, protein100: 10, carbs100: 30, fat100: 9, units: { 'Stück': 350 } },
  { name: 'Testöl', aliases: [], kcal100: 900, protein100: 0, carbs100: 0, fat100: 100, units: { 'Sprühstoß': 0.5 } },
]);
const sources = (mine = []) => ({ foods, own: new Map(), mine: byName(mine) });
const raw = (fields) => ({
  name: 'Testpizza', grams: 100, count: 2, unit: 'Stück', kcal100: 250, protein100: 10, carbs100: 30, fat100: 9, ...fields,
});
const pictured = (fields) => readMeal({ name: 'x', assumption: '', items: [raw({ seen: true, assumed: true, ...fields })] },
  { pictured: true }).items[0];
const resolved = (entry, mine) => resolveItem(entry, sources(mine));
const amount = ({ grams, count, unit, seen }) => [grams, count, unit, seen];
const meal = (items, input = '') => ({
  id: 'm', at: '2027-01-05T12:00:00+01:00', source: 'photo', input, name: 'x', portion: 1, items, assumption: '',
  state: 'estimated', byHand: false, favorite: false, photo: 'p',
});
const check = (before, entry, { input = '', along = true, mine } = {}) => {
  const quick = meal([before], input);
  const sent = snapshot([quick]).map((was) => (along ? { ...was, seen: true } : was));
  const [updated] = applyChecks([quick], sent, [{ ref: 1, items: [entry], reason: '' }], (e) => resolved(e, mine),
    sources(mine)).updates;
  return amount(updated.items[0]);
};

test('pieces estimated from the picture keep their grams; the table stands in without it', () => {
  assert.deepEqual(amount(resolved(pictured())), [100, 2, 'Stück', true]);
  assert.equal(resolved(pictured()).weighed, undefined);
  assert.equal(resolved(raw()).grams, 700);
  // Old answers, without pictures, or nonsense.
  assert.equal(resolved(readMeal({ items: [raw()] }, { pictured: true }).items[0]).grams, 700);
  assert.equal(resolved(readMeal({ items: [raw({ seen: true })] }).items[0]).grams, 700);
  assert.equal(resolved(pictured({ grams: 0.4 })).grams, 700);
});

test('own weight, a spray and a pack win over the picture', () => {
  assert.deepEqual(amount(resolved(pictured(), [{ name: 'Testpizza', units: { 'Stück': 80 } }])), [160, 2, 'Stück', undefined]);
  const spray = { name: 'Testöl', grams: 9, unit: 'Sprühstoß', kcal100: 900, protein100: 0 };
  assert.equal(resolved({ ...raw(spray), seen: true }).grams, 1);
  assert.equal(pictured(spray).seen, undefined);
  assert.equal(resolved({ ...pictured(), weighed: true }).weighed, true);
});

test('seen is not assumed, so the usual amount does not replace it', () => {
  assert.equal(pictured().assumed, false);
  const older = [1, 2, 3].map((i) => ({ ...meal([{ ...resolved(raw({ grams: 300, unit: 'g' })), assumed: false }]), id: `o${i}` }));
  const now = Date.parse('2027-01-06T12:00:00+01:00');
  const usual = (item) => withUsual({ items: [item], text: 'Testpizza' }, older, sources(), now).items[0].grams;
  assert.equal(usual(resolved(raw({ assumed: true }))), 300);
  assert.equal(usual(resolved(pictured())), 100);
  // Unseen frying oil stays the one spray.
  const oil = pictured({ name: 'Bratöl', grams: 10, unit: 'g' });
  assert.equal(fryingOil([oil])[0].grams, 0.5);
});

test('the check: grams seen in the picture count, before or now', () => {
  const table = { ...resolved(raw()), from: 'ai' };
  assert.deepEqual(check(table, raw({ grams: 180, seen: true })), [180, 2, 'Stück', true]);
  assert.deepEqual(check(table, raw({ grams: 180, seen: true }), { along: false }), [700, 2, 'Stück', undefined]);
  const seen = resolved(pictured());
  assert.deepEqual(check(seen, raw({ grams: 500 })), [100, 2, 'Stück', true]);
  assert.deepEqual(check(seen, raw({ grams: 500, count: 3 })), [150, 3, 'Stück', true]);
  assert.deepEqual(check(seen, raw({ grams: 180, seen: true })), [180, 2, 'Stück', true]);
  assert.deepEqual(check({ ...table, usual: true }, raw({ grams: 180, seen: true })), [700, undefined, undefined, undefined]);
});

test('the check: grams or millilitres the person named stay', () => {
  const named = resolved(raw({ grams: 220, count: undefined, unit: 'g', assumed: false }));
  for (const input of ['220 g Testpizza', 'Testpizza, 220g', 'Testpizza 0,22 kg und Testsaft']) {
    assert.equal(check(named, raw({ grams: 300, seen: true, unit: 'g' }), { input })[0], 220);
  }
  assert.equal(check(named, raw({ grams: 300, unit: 'g' }), { input: '2 Stück Testpizza' })[0], 300);
  assert.equal(check(named, raw({ grams: 300, unit: 'g' }), { input: '50 g Testsaft und Testpizza' })[0], 300);
});

test('without pictures the prompts and the schema say nothing of it', () => {
  const plain = [mealTask({ text: 'x' }), checkTask([{ ref: 1, name: 'x', input: 'x', items: [] }])];
  for (const task of plain) {
    assert.doesNotMatch(JSON.stringify(task), /seen|am Bild|nicht im Bild/);
    assert.match(task.prompt, /\n- Ohne Menge: eine in Deutschland übliche Portion\. Anhalt: /);
  }
  const meal_ = mealTask({ images: ['a'] });
  const checked = checkTask([{ ref: 1, name: 'x', input: 'x', items: [], images: ['a'] }]);
  for (const task of [meal_, checked]) {
    assert.match(task.prompt, /\n- Ohne Menge und ohne Bild des Essens: eine in Deutschland übliche Portion\. Anhalt: /);
    assert.match(task.prompt, /Ohne Menge Genanntes, nicht im Bild:/);
    assert.match(task.prompt, /seen je Zutat: true nur/);
  }
  assert.ok(meal_.schema.properties.items.items.required.includes('seen'));
  assert.match(checked.prompt, /schätze die Gramm dort selbst am Bild/);
  const answer = { checks: [{ ref: 1, items: [raw({ seen: true })], reason: '' }] };
  assert.equal(readChecks(answer, [1])[0].items[0].seen, true);
});

test('„seen“ stays in a backup and goes with the amount', () => {
  const item = resolved(pictured());
  const file = makeBackup({ meals: [meal([item])], dishes: [], prepared: [], profile: {} }, new Date('2027-01-05'));
  assert.equal(readBackup(JSON.stringify(file)).data.meals[0].items[0].seen, true);
  assert.equal(setItem(meal([item]), 0, { grams: 150 }).items[0].seen, undefined);
});
