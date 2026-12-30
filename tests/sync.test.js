import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changes } from '../sync.js';

const meal = (id, extra) => ({ id, name: id, items: [{ name: 'Testbrei', grams: 100 }], ...extra });

test('nothing differs: nothing is taken over, whatever the order of records and fields', () => {
  const current = { meals: [meal('b'), meal('a')], profile: { likes: [], dishes: {} } };
  const stored = { meals: [meal('a'), meal('b')], profile: { dishes: {}, likes: [] } };
  assert.deepEqual(changes(current, stored, ['meals']), {});
});

test('what is the same stays the same object, the rest is taken from the database', () => {
  const current = { meals: [meal('a'), meal('b')], jobs: {}, ai: { on: true, key: 'x' } };
  const stored = { meals: [meal('a'), meal('b', { name: 'neu' }), meal('c')], jobs: { c: { tries: 1 } }, ai: { on: true, key: 'x' } };
  const found = changes(current, stored, ['meals']);
  assert.deepEqual(Object.keys(found), ['meals', 'jobs']);
  assert.equal(found.meals[0], current.meals[0]);
  assert.deepEqual(found.meals.map((m) => m.name), ['a', 'neu', 'c']);
});

test('a record that is gone or a value that was removed is taken over', () => {
  const found = changes({ meals: [meal('a')], fridge: { day: '2027-01-05' } }, { meals: [], fridge: null }, ['meals']);
  assert.deepEqual(found, { meals: [], fridge: null });
});
