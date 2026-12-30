import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cook, countText, spokenPortions, eat, giveBack, keep, portionOfGrams, portionsText, potNow, setLeft, statusOf, weighPot } from '../prepared.js';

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

test('more than is left cannot be eaten', () => {
  const { prepared, meal } = eat({ ...cooked(), left: 0.5 }, 2, day(6));
  assert.deepEqual([prepared.left, meal.portion], [0, 0.5]);
});

test('eating is taken back into the stock, or as the entry that was used up', () => {
  const before = cooked({ portions: 2 });
  assert.equal(giveBack(eat(before, 1).prepared, before, 1).left, 2);
  assert.equal(giveBack({ ...before, left: 0.5 }, before, 1).left, 1.5);
  assert.equal(giveBack(undefined, { ...before, left: 1 }, 1).left, 1);
});

test('the portions left can be corrected, a portion weighs the same', () => {
  const prepared = cooked({ potGrams: 1500 });
  assert.deepEqual([setLeft(prepared, 1).portions, setLeft(prepared, 1).potGrams], [3, 1500]);
  const more = setLeft(prepared, 4);
  assert.deepEqual([more.portions, more.potGrams, portionOfGrams(more, 500)], [4, 2000, 1]);
  assert.equal(setLeft(cooked(), 2).potGrams, null);
});

test('a pot weighed later counts what is left', () => {
  const weighed = weighPot({ ...cooked(), left: 2 }, 900);
  assert.equal(portionOfGrams(weighed, 450), 1);
  assert.equal(potNow(weighed), 900);
  assert.equal(potNow(eat(weighed, 1).prepared), 450);
  assert.equal(weighPot(weighed, null).potGrams, null);
  assert.equal(potNow(cooked()), null);
});

test('portions in words', () => {
  assert.deepEqual([0.5, 1, 1.5, 2, 0.7, 2.333].map(portionsText),
    ['½ Portion', '1 Portion', '1½ Portionen', '2 Portionen', '0,7 Portionen', '2,3 Portionen']);
});

test('an entry says that others ate from the pot only where they did', () => {
  assert.equal('shared' in cooked(), false);
  assert.equal(cooked({ shared: true }).shared, true);
});

test('eighths are written as fractions, anything else as a decimal', () => {
  assert.deepEqual([0.125, 0.25, 0.375, 0.5, 0.625, 0.75, 0.875, 1, 1.25, 2.375, 3].map(countText),
    ['⅛', '¼', '⅜', '½', '⅝', '¾', '⅞', '1', '1¼', '2⅜', '3']);
  assert.deepEqual([0.7, 1.13, 0.333].map(countText), ['0,7', '1,1', '0,3']);
  assert.deepEqual([0.125, 0.75, 1, 1.125, 0.7].map(portionsText),
    ['⅛ Portion', '¾ Portion', '1 Portion', '1⅛ Portionen', '0,7 Portionen']);
  assert.deepEqual([0.125, 1.375, 2].map(spokenPortions),
    ['ein Achtel Portion', '1 und drei Achtel Portionen', '2 Portionen']);
});

test('eating an eighth eight times uses one portion up exactly', () => {
  let prepared = cooked({ portions: 1 });
  for (let i = 0; i < 7; i += 1) prepared = eat(prepared, 0.125, day(6)).prepared;
  assert.equal(prepared.left, 0.125);
  assert.equal(eat(prepared, 0.125, day(6)).prepared.left, 0);
  assert.equal(eat(cooked(), 0.125, day(6)).prepared.left, 2.875);
});
