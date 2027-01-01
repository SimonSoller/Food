// Which products of photographed packs are offered to be remembered. Every food here is invented.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyChecks, snapshot } from '../check.js';
import { createFoods } from '../foods.js';
import { forgetPacks, nameProblem, newestPacks, packsOf, rememberPacks, shortName } from '../packs.js';
import { frequentProduct } from '../tablereport.js';

const item = (name, more = {}) => ({
  name, grams: 200, kcal100: 62, protein100: 11, carbs100: 4, fat100: 0.2, from: 'label', ...more,
});
const meal = (id, items, more = {}) => ({
  id, at: '2027-01-05T12:00:00+01:00', source: 'photo', photo: `p-${id}`, state: 'estimated', items, ...more,
});
const names = (found) => found.map(({ name }) => name);

test('only values read from a pack are offered, each product once', () => {
  const found = packsOf(meal('m1', [
    item('Nordtal Skyr', { unit: 'Becher', count: 1 }), item('nordtal skyr', { kcal100: 90 }), item('Testbrot', { from: 'table' }),
    item('Ohnewert', { kcal100: null }), item('Unsinn', { kcal100: 30, protein100: 90 }), item('Keksfein'),
  ]), {});
  assert.deepEqual(found, [
    { key: 'nordtal skyr', name: 'Nordtal Skyr', kcal100: 62, protein100: 11, carbs100: 4, fat100: 0.2 },
    { key: 'keksfein', name: 'Keksfein', kcal100: 62, protein100: 11, carbs100: 4, fat100: 0.2 },
  ]);
});

test('nothing for what is known, declined, shared, prepared, copied or not estimated yet', () => {
  const items = [item('Nordtal Skyr')];
  const offered = (more, options = {}) => names(packsOf(meal('m1', items, more), options));
  assert.deepEqual(offered({}), ['Nordtal Skyr']);
  assert.deepEqual(offered({}, { mine: [{ id: 'f1', name: 'Nordtal Skyr', kcal100: 62 }] }), []);
  assert.deepEqual(offered({}, { mine: [{ id: 'f1', name: 'Quark', aliases: ['nordtal skyr'], kcal100: 62 }] }), []);
  // A food that only knows a weight still lacks the values.
  assert.deepEqual(offered({}, { mine: [{ id: 'f1', name: 'Nordtal Skyr', units: { Becher: 150 } }] }), ['Nordtal Skyr']);
  assert.deepEqual(offered({}, { dismissed: ['nordtal skyr'] }), []);
  for (const more of [{ source: 'shared' }, { source: 'prepared' }, { again: true }, { photo: null }, { state: 'waiting' }]) {
    assert.deepEqual(offered(more), [], JSON.stringify(more));
  }
});

test('„Heute“ takes the newest meal of today or yesterday that has something to offer', () => {
  const meals = [
    meal('old', [item('Altes')], { at: '2027-01-03T12:00:00+01:00' }),
    meal('yesterday', [item('Gestriges')], { at: '2027-01-04T12:00:00+01:00' }),
    meal('plain', [item('Reis', { from: 'table' })], { at: '2027-01-05T18:00:00+01:00' }),
    meal('busy', [item('Laufendes')], { at: '2027-01-05T19:00:00+01:00' }),
  ];
  const found = newestPacks(meals, { today: '2027-01-05', pending: ['busy'] });
  assert.deepEqual([found.meal.id, names(found.packs)], ['yesterday', ['Gestriges']]);
  assert.equal(newestPacks(meals, { today: '2027-01-06' })?.meal.id, 'busy');
  assert.equal(newestPacks(meals, { today: '2027-01-07' }), null);
});

test('remembering keeps a learned weight and invents none; „Rückgängig“ gives back what was there', () => {
  const list = [{ id: 'f1', name: 'Nordtal Skyr', units: { Becher: 150 } }];
  const packs = packsOf(meal('m1', [item('Nordtal Skyr'), item('Keksfein', { unit: 'Riegel', count: 2 })]), {});
  const made = rememberPacks(list, packs);
  assert.deepEqual(made.list.map(({ name, kcal100, protein100, units, aliases }) => [name, kcal100, protein100, units, aliases]), [
    ['Nordtal Skyr', 62, 11, { Becher: 150 }, undefined], ['Keksfein', 62, 11, undefined, undefined],
  ]);
  assert.deepEqual(forgetPacks(made.list, made.undo), list);
  const edited = made.list.map((food) => (food.name === 'Keksfein' ? { ...food, aliases: ['Keks'] } : food));
  assert.deepEqual(names(forgetPacks(edited, made.undo)), ['Nordtal Skyr', 'Keksfein']);
});

test('a product offered from its photo is not asked to be photographed by the other card', () => {
  const meals = ['m1', 'm2', 'm3'].map((id) => meal(id, [item('Wunderkeks')]));
  const options = { foods: { has: () => false }, mine: [] };
  assert.equal(frequentProduct(meals, options), null);
  assert.equal(frequentProduct(meals.map((m) => ({ ...m, photo: null })), options), 'Wunderkeks');
});

test('the short name the text used is offered as another name, where it is safe', () => {
  assert.equal(shortName('Skyr 200 g', 'Nordtal Skyr Natur'), 'Skyr');
  assert.equal(shortName('200 g skyr natur und 1 Becher', 'Nordtal Skyr Natur Becher'), 'Skyr Natur');
  for (const text of ['', '200 g Nordtal Skyr Natur', 'Skyrdrink 200 g', 'Quark mit 200 g']) {
    assert.equal(shortName(text, 'Nordtal Skyr Natur'), null, text);
  }
  assert.equal(shortName('Brot mit Ei', 'Aufstrich mit 3 Kräutern'), null);

  const short = (items, mine = [], input = 'Skyr 200 g') => packsOf(meal('m1', items, { input }), { mine }).map((p) => p.short);
  const skyr = item('Nordtal Skyr Natur');
  assert.deepEqual(short([skyr]), ['Skyr']);
  assert.deepEqual(short([skyr], [], ''), [undefined]);
  // Another food has it, two packs share it, another ingredient is called so, or there is no room for it.
  assert.deepEqual(short([skyr], [{ id: 'f1', name: 'Quark', aliases: ['Skyr'], kcal100: 62 }]), [undefined]);
  assert.deepEqual(short([skyr, item('Alpen Skyr')]), [undefined, undefined]);
  assert.deepEqual(short([skyr, item('Alpen Skyr')], [{ id: 'f1', name: 'Alpen Skyr', kcal100: 62 }]), [undefined]);
  assert.deepEqual(short([skyr, item('Skyr', { from: 'table' })]), [undefined]);
  const full = { id: 'f1', name: 'Nordtal Skyr Natur', aliases: ['a', 'b', 'c', 'd', 'e'], units: { Becher: 150 } };
  assert.deepEqual(short([skyr], [full]), [undefined]);
});

test('the short name is stored with the food and goes with „Rückgängig“', () => {
  const packs = packsOf(meal('m1', [item('Nordtal Skyr Natur')], { input: 'Skyr 200 g' }), {});
  const made = rememberPacks([], packs);
  assert.deepEqual([made.list[0].name, made.list[0].aliases, 'short' in made.list[0]], ['Nordtal Skyr Natur', ['Skyr'], false]);
  assert.deepEqual(forgetPacks(made.list, made.undo), []);
});

// The table as far as the names here go.
const table = createFoods(['Reis, roh', 'Skyr', 'Testbrot'].map((name) => ({
  name, aliases: name === 'Reis, roh' ? ['Reis'] : [], group: 'side', kcal100: 350, protein100: 7, carbs100: 77, fat100: 1,
})));

test('a name of the table is generic: answered for that meal only, and never the name of the food by itself', () => {
  const rice = item('Reis, roh');
  const found = packsOf(meal('m1', [rice], { input: '100 g Reis' }), { foods: table });
  assert.deepEqual(found.map(({ name, generic, short }) => [name, generic, short]), [['Reis, roh', true, undefined]]);
  // Not put off for good by its name, only for the meal.
  assert.equal(packsOf(meal('m2', [rice]), { foods: table, dismissed: ['reis roh'] }).length, 1);
  assert.equal(packsOf(meal('m1', [rice], { noPack: ['reis roh'] }), { foods: table }).length, 0);
  assert.equal(packsOf(meal('m3', [item('Nordtal Reis Basmati')]), { foods: table })[0].generic, undefined);
});

test('a short name that the table knows is not on by itself', () => {
  const short = (name, input) => packsOf(meal('m1', [item(name)], { input }), { foods: table })
    .map((pack) => [pack.short, !!pack.shortOff]);
  assert.deepEqual(short('Nordtal Skyr', '200 g Skyr'), [['Skyr', true]]);
  assert.deepEqual(short('Nordtal Taler', '2 Taler'), [['Taler', false]]);
});

test('the own name of a generic pack: none yet, taken, or fine even if it is generic', () => {
  const mine = [{ id: 'f1', name: 'Nordtal Reis', aliases: ['Basmati'], kcal100: 350 }, { id: 'f2', name: 'Testreis', units: { Portion: 60 } }];
  assert.equal(nameProblem(mine, ' '), '');
  assert.match(nameProblem(mine, 'basmati'), /gibt es schon/);
  assert.match(nameProblem([], 'Alpen Reis', ['alpen reis']), /gibt es schon/);
  for (const name of ['Alpen Reis', 'Reis', 'Testreis']) assert.equal(nameProblem(mine, name), null, name);
  const [pack] = packsOf(meal('m1', [item('Reis, roh')]), { foods: table });
  const made = rememberPacks([], [{ ...pack, name: 'Alpen Reis' }]);
  assert.deepEqual(Object.keys(made.list[0]).sort(), ['carbs100', 'fat100', 'id', 'kcal100', 'name', 'protein100']);
});

test('the check may name a pack with more or fewer words: it stays the pack, under its name', () => {
  const answered = (names, packs = ['Nordtal Reis Basmati']) => {
    const before = meal('m1', packs.map((name) => item(name)), { name: 'Essen', byHand: false, portion: 1, assumption: '', input: '' });
    const checks = [{ ref: 1, reason: '', items: names.map((name) => ({ name, grams: 100 })) }];
    const resolve = (raw) => ({ ...raw, kcal100: 500, protein100: 1, carbs100: 1, fat100: 1, from: 'table' });
    const [after] = applyChecks([before], snapshot([before]), checks, resolve).updates;
    return after.items.map(({ name, from, kcal100 }) => [name, from, kcal100]);
  };
  const kept = [['Nordtal Reis Basmati', 'label', 62]];
  assert.deepEqual(answered(['Reis Basmati']), kept);
  assert.deepEqual(answered(['Nordtal Reis Basmati, roh']), kept);
  // Other words, or two that would fit: it is not guessed.
  assert.deepEqual(answered(['Reis, roh']), [['Reis, roh', 'table', 500]]);
  assert.deepEqual(answered(['Reis', 'Basmati']).map(([, from]) => from), ['table', 'table']);
  assert.deepEqual(answered(['Reis'], ['Nordtal Reis', 'Alpen Reis']).map(([, from]) => from), ['table']);
});

test('a weight read from the pack goes into the own food; the own weight wins; a guess does not go', () => {
  const read = item('Zauberpatty', { unit: 'Stück', count: 2, grams: 150, weighed: true });
  const packs = packsOf(meal('m1', [read, item('Keksfein', { unit: 'Riegel', count: 1 })]), {});
  assert.deepEqual(packs.map(({ units }) => units), [{ 'Stück': 75 }, undefined]);
  assert.deepEqual(rememberPacks([], packs).list[0].units, { 'Stück': 75 });
  const list = [{ id: 'f1', name: 'Zauberpatty', units: { 'Stück': 80 } }];
  assert.deepEqual(rememberPacks(list, packs).list[0].units, { 'Stück': 80 });
});
