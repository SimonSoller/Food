import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { readItem } from '../backup.js';
import { applyChecks, snapshot } from '../check.js';
import { createFoods } from '../foods.js';
import { similarKey, usualGrams, withUsual } from '../habits.js';
import { byName, ownNames } from '../mine.js';
import { consistent, kcalOf, rememberedMeal, resolveItem, setItem } from '../nutrition.js';
import { readMeal } from '../tasks.js';

const table = JSON.parse(readFileSync(new URL('../data/foods.json', import.meta.url), 'utf8'));
const entries = Array.isArray(table) ? table : table.foods;
const foods = createFoods(entries);
const sources = { foods, own: new Map(), mine: byName([]) };
const NOW = Date.parse('2027-03-31T12:00:00Z');

const rice = (grams, more) => ({ name: 'Reis, gekocht', grams, kcal100: 117, protein100: 2.5, carbs100: 25, fat100: 0.3, from: 'table', ...more });
let n = 0;
const meal = (items, more) => ({
  id: `m-${n += 1}`, at: new Date(NOW - n * 3_600_000).toISOString(), source: 'text', input: '', portion: 1,
  state: 'estimated', items, ...more,
});
const said = (grams) => meal([rice(grams, { assumed: false })]);
const usual = (meals) => usualGrams(rice(180), meals, sources, NOW);

test('usualGrams: the median of amounts somebody gave, at least three, not too far apart', () => {
  assert.equal(usual([said(60), said(70)]), null);
  assert.equal(usual([said(60), said(70), said(75)]), 70);
  assert.equal(usual([said(60), said(70), said(80), said(300)]), 75);
  assert.equal(usual([said(30), said(70), said(200)]), null);
  // Only the newest ten count.
  assert.equal(usual([...Array.from({ length: 10 }, () => said(70)), ...Array.from({ length: 20 }, () => said(200))]), 70);
  // The portion belongs to what was eaten.
  assert.equal(usual([said(140), said(140), said(140)].map((m) => ({ ...m, portion: 0.5 }))), 70);
});

test('usualGrams: assumed, old, prepared and other foods do not count', () => {
  const three = (make) => usual([make(), make(), make()]);
  assert.equal(three(() => meal([rice(70, { assumed: true })])), null);
  assert.equal(three(() => ({ ...said(70), at: new Date(NOW - 91 * 86_400_000).toISOString() })), null);
  assert.equal(three(() => ({ ...said(70), source: 'prepared' })), null);
  assert.equal(three(() => ({ ...said(70), state: 'waiting' })), null);
  assert.equal(three(() => meal([rice(70, { name: 'Reis, roh', kcal100: 351, assumed: false })])), null);
  // Without a flag: by hand, or a number typed for this food.
  assert.equal(three(() => meal([rice(70)])), null);
  assert.equal(three(() => meal([rice(70)], { source: 'hand' })), 70);
  assert.equal(three(() => meal([rice(70)], { input: '70 g Reis, Hähnchen' })), 70);
  assert.equal(three(() => meal([rice(70)], { input: 'Reis, 200 g Hähnchen' })), null);
});

test('withUsual: only a food the text names without an amount, and only an assumed one', () => {
  const meals = [said(70), said(70), said(70)];
  const run = (text, assumed = true, extra = {}) => withUsual({
    items: [rice(180, { assumed, count: 1, unit: 'Portion' })], text, ...extra,
  }, meals, sources, NOW);
  const taken = run('Reis mit Hähnchen', true, { assumption: '180 g Reis, 150 g Hähnchen angenommen' });
  assert.deepEqual(taken.items[0], rice(70, { assumed: true, usual: true }));
  assert.equal(taken.assumption, '70 g Reis, wie sonst; 150 g Hähnchen');
  for (const text of ['200 g Reis', 'Reis, 200 g', 'ein Teller Reis', 'wenig Reis', 'Paella', '']) {
    assert.equal(run(text).items[0].grams, 180, text);
  }
  assert.equal(run('Reis', false).items[0].grams, 180);
  assert.equal(withUsual({ items: [rice(180)], text: 'Reis' }, meals, sources, NOW).items[0].grams, 180);
  assert.equal(run('200 g Reis').items[0].assumed, false);
  assert.equal(run('Reis', undefined, { simple: true }).items[0].grams, 70);
});

test('an amount changed by hand is the person\'s own', () => {
  const changed = setItem({ items: [rice(70, { assumed: true, usual: true })] }, 0, { grams: 90 }).items[0];
  assert.equal(changed.assumed, false);
  assert.ok(!('usual' in changed));
});

test('the flag is read, kept and survives a backup; anything else is ignored', () => {
  const raw = (assumed) => readMeal({ items: [{ name: 'Reis', grams: 70, kcal100: 117, assumed }] }).items[0];
  assert.equal(raw(true).assumed, true);
  assert.ok(!('assumed' in raw('yes')));
  assert.equal(resolveItem(raw(true), sources).assumed, true);
  assert.equal(readItem(rice(70, { assumed: true, usual: true })).usual, true);
  assert.equal(readItem(rice(70, { assumed: false })).assumed, false);
});

test('similarKey: the same pieces in another order, amounts with their piece', () => {
  for (const [a, b] of [['Müsli mit Milch', 'Milch und Müsli'], ['ein Kaffee', 'Kaffee'],
    ['2 Scheiben Brot, Käse', 'Käse und 2 Scheiben Brot'], ['Nudeln mit Tomatensoße und Käse', 'Käse mit Tomatensoße und Nudeln']]) {
    assert.equal(similarKey(a), similarKey(b), a);
  }
  for (const [a, b] of [['2 Scheiben Brot, Käse', 'Brot, 2 Scheiben Käse'], ['1,5 l Milch', '5 l Milch, 1'],
    ['kleiner Apfel', 'Apfel'], ['Reis, roh', 'Reis, gekocht'], ['200 g Reis', '100 g Reis']]) {
    assert.ok(similarKey(a) === null || similarKey(a) !== similarKey(b), a);
  }
  for (const text of ['Kaffee ohne Zucker', 'Brot, kein Käse', 'Reis, 200 g', 'Reis, gekocht', 'Tee oder Kaffee', '']) {
    assert.equal(similarKey(text), null, text);
  }
});

test('rememberedMeal: the same text first, then a similar one', () => {
  const past = (input, name) => meal([rice(70)], { input, name, byHand: true });
  const meals = [past('Milch und Müsli', 'other order'), past('Müsli mit Milch', 'same text')];
  assert.equal(rememberedMeal(meals, 'Müsli mit Milch').name, 'same text');
  assert.equal(rememberedMeal([meals[0]], 'Müsli mit Milch').name, 'other order');
  assert.equal(rememberedMeal(meals, 'Müsli ohne Milch'), null);
});

test('ownNames: the own kind stands for what the table calls the same', () => {
  const own = [['Testmilch 1,8 %', 'Milch'], ['Testquark', 'Quark'], ['Testkäse', 'Käse'], ['Testbrot', 'Brot'],
    ['Testreis', 'Reis'], ['Testöl', 'Öl'], ['Testjoghurt', 'Joghurt']]
    .map(([name, alias], i) => ({ id: `f-${i}`, name, aliases: [alias], kcal100: 100 }));
  const name = (ai, text = '', more = {}) => ownNames(own, text, foods)({ name: ai, ...more }).name;
  for (const ai of ['Milch 3,5 %', 'Kuhmilch', 'Milch, 3,5 % Fett']) assert.equal(name(ai), 'Testmilch 1,8 %', ai);
  assert.equal(name('Speisequark 40 %'), 'Testquark');
  assert.equal(name('Schnittkäse'), 'Testkäse');
  assert.equal(name('Mischbrot'), 'Testbrot');
  assert.equal(name('Rapsöl'), 'Testöl');
  for (const ai of ['Hafermilch', 'Buttermilch', 'Kokosmilch', 'griechischer Joghurt', 'Sojajoghurt', 'Gouda',
    'Frischkäse', 'Vollkornbrot', 'Olivenöl', 'Butter', 'Reis, gekocht', 'Reis, roh']) assert.equal(name(ai), ai, ai);
  for (const text of ['Vollmilch', 'Milch 3,5', '3,5 % Milch', 'Magermilch']) {
    assert.equal(name('Milch 3,5 %', text), 'Milch 3,5 %', text);
  }
  assert.equal(name('Milch 3,5 %', '1,5 l Milch'), 'Testmilch 1,8 %');
  assert.equal(name('Milch 3,5 %', '', { label: true }), 'Milch 3,5 %');
  const two = [...own, { id: 'f-9', name: 'Andere', aliases: ['Vollmilch'], kcal100: 60 }];
  assert.equal(ownNames(two, '', foods)({ name: 'Milch 3,5 %' }).name, 'Milch 3,5 %');
});

test('calories against macros: every food of the table passes', () => {
  assert.deepEqual(entries.filter((entry) => !consistent(entry) || kcalOf(entry) !== entry.kcal100).map((e) => e.name), []);
});

test('calories against macros: kilojoules are converted, nonsense is marked, real exceptions pass', () => {
  const values = (name, kcal100, protein100, carbs100, fat100) => ({ name, kcal100, protein100, carbs100, fat100 });
  assert.equal(kcalOf(values('Testriegel', 1674, 10, 50, 18)), 400);
  assert.equal(readMeal({ items: [{ ...values('Testriegel', 1674, 10, 50, 18), grams: 40 }] }).items[0].kcal100, 400);
  assert.ok(consistent(values('Wodka', 230, 0, 0, 0)));
  assert.ok(consistent(values('Kaugummi zuckerfrei', 220, 0, 85, 0)));
  for (const wrong of [values('Testbrei', 500, 5, 20, 2), values('Testbrei', 100, 10, 60, 20)]) {
    const item = resolveItem({ ...wrong, grams: 100 }, sources);
    assert.equal(item.unsure, true);
    assert.equal(item.kcal100, wrong.kcal100);
  }
  // The table wins over values that do not fit, also over those of a pack.
  const read = resolveItem({ ...values('Magerquark', 500, 12, 4, 0), grams: 100, label: true }, sources);
  assert.equal(read.from, 'table');
});

test('the check leaves a usual amount as it is', () => {
  const taken = rice(70, { assumed: true, usual: true });
  const before = meal([taken], { at: new Date().toISOString() });
  const { updates } = applyChecks([before], snapshot([before]), [{ ref: 1, items: [{ name: 'Reis, gekocht', grams: 180, count: 1, unit: 'Portion' }], reason: '' }],
    (raw) => resolveItem(raw, sources));
  const { grams, assumed, usual } = updates[0].items[0];
  assert.deepEqual([grams, assumed, usual, updates[0].items[0].unit], [70, true, true, undefined]);
});
