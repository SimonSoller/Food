import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cook, eat, keep, portionOfGrams, statusOf } from '../prepared.js';

const items = [{ name: 'Testeintopf', grams: 300, kcal100: 100, protein100: 8, carbs100: 5, fat100: 2, from: 'table' }];
const dish = { id: 'd1', name: 'Eintopf', items };
const day = (d, month = 0, year = 2027) => new Date(year, month, d, 12);
const cooked = (options) => cook(dish, { now: day(5), ...options });

test('cooking puts the portions on stock', () => {
  const prepared = cooked();
  assert.deepEqual({ ...prepared, id: null },
    { id: null, dishId: 'd1', name: 'Eintopf', cookedAt: '2027-01-05', portions: 3, left: 3, items, potGrams: null });
  assert.notEqual(prepared.items[0], items[0]);
});

test('eating gives the meal and the rest', () => {
  const prepared = cooked();
  const { prepared: rest, meal } = eat(prepared, 1.5, day(6));
  assert.equal(rest.left, 1.5);
  assert.equal(prepared.left, 3);
  assert.equal(meal.source, 'prepared');
  assert.equal(meal.state, 'checked');
  assert.equal(meal.byHand, false);
  assert.equal(meal.portion, 1.5);
  assert.deepEqual(meal.items, items);
  assert.ok(meal.at.startsWith('2027-01-06T12:00:00'));
});

test('halves and quarters go down to exactly zero', () => {
  let prepared = cooked({ portions: 2 });
  for (const portion of [0.5, 0.25, 0.25, 0.5, 0.25, 0.25]) prepared = eat(prepared, portion, day(6)).prepared;
  assert.equal(prepared.left, 0);
  assert.equal(eat(cooked({ portions: 1 }), 2, day(6)).prepared.left, 0);
  let thirds = cooked({ portions: 1 });
  for (let i = 0; i < 3; i += 1) thirds = eat(thirds, 1 / 3, day(6)).prepared;
  assert.equal(thirds.left, 0);
});

test('a weighed pot gives the share of a portion', () => {
  assert.equal(portionOfGrams(cooked({ potGrams: 1500 }), 500), 1);
  assert.equal(portionOfGrams(cooked({ potGrams: 1500 }), 250), 0.5);
  assert.equal(portionOfGrams(cooked(), 250), null);
});

test('third day: eat it up, afterwards ask', () => {
  const prepared = cooked();
  const status = (d) => statusOf(prepared, day(d));
  assert.deepEqual([status(5), status(6), status(7), status(8)], ['fresh', 'fresh', 'last', 'ask']);
});

test('the days count across a month and a year', () => {
  const january = cooked({ now: day(30) });
  assert.equal(statusOf(january, day(1, 1)), 'last');
  assert.equal(statusOf(january, day(2, 1)), 'ask');
  const december = cooked({ now: day(31, 11, 2026) });
  assert.equal(statusOf(december, day(2)), 'last');
});

test('„noch da“ asks again on the next day', () => {
  const kept = keep(cooked(), day(8));
  assert.equal(kept.askedAt, '2027-01-08');
  assert.equal(statusOf(kept, day(8)), 'fresh');
  assert.equal(statusOf(kept, day(9)), 'ask');
});
