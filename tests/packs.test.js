// Which products of photographed packs are offered to be remembered. Every food here is invented.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { forgetPacks, newestPacks, packsOf, rememberPacks, shortName } from '../packs.js';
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
