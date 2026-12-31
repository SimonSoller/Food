import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createFoods } from '../foods.js';
import { sums } from '../nutrition.js';
import {
  adaptPortion, DEFAULT_SHARES, groupOf, learnedShares, mixPortions, portionFactor, prepTarget, scaleItems, slotOf, slotTarget,
} from '../portions.js';

const food = (name, group, kcal100, protein100) => ({ name, aliases: [], group, kcal100, protein100, carbs100: 0, fat100: 0 });
const foods = createFoods([
  food('Testnudeln', 'side', 100, 4),
  food('Testöl', 'side', 900, 0),
  food('Testtofu', 'protein', 100, 12),
  food('Testgemüse', 'veg', 100, 2),
]);
const item = (name, grams, kcal100, protein100 = 0) => ({ name, grams, kcal100, protein100, carbs100: 0, fat100: 0, from: 'table' });
const pasta = (grams = 400) => item('Testnudeln', grams, 100);
const tofu = (grams = 200) => item('Testtofu', grams, 100, 12);
const grams = (result) => result.items.map((i) => i.grams);
const adapt = (items, target, direction = 'keep') => adaptPortion(items, { target, direction, foods });

test('the time of day gives the slot', () => {
  const at = (h, m) => slotOf(new Date(2027, 0, 5, h, m));
  assert.deepEqual([at(0, 0), at(10, 30), at(10, 31), at(16, 0), at(16, 1), at(23, 59)],
    ['breakfast', 'breakfast', 'lunch', 'lunch', 'dinner', 'dinner']);
});

test('the rest is shared among the slots still to come', () => {
  const lunch = slotTarget({ goalKcal: 2000, eatenKcal: 400, slot: 'lunch' });
  assert.equal(Math.round(lunch), 747);
  assert.equal(Math.round(slotTarget({ goalKcal: 2000, eatenKcal: 400, slot: 'dinner' })), 1600);
  assert.equal(slotTarget({ goalKcal: 2000, eatenKcal: 0, slot: 'breakfast' }), 500);
  const own = { breakfast: 0, lunch: 60, dinner: 40 };
  assert.equal(slotTarget({ goalKcal: 2000, eatenKcal: 500, slot: 'lunch', shares: own }), 900);
  assert.equal(slotTarget({ goalKcal: 2000, eatenKcal: 0, slot: 'breakfast', shares: own }), null);
});

test('no goal gives no target, an exceeded goal gives zero', () => {
  assert.equal(slotTarget({ goalKcal: null, eatenKcal: 0, slot: 'lunch' }), null);
  assert.equal(slotTarget({ goalKcal: 2000, eatenKcal: 2500, slot: 'dinner' }), 0);
  assert.equal(prepTarget({ goalKcal: null }), null);
});

test('cooking ahead takes the share of the whole goal', () => {
  assert.equal(prepTarget({ goalKcal: 2000 }), 700);
  assert.equal(prepTarget({ goalKcal: 2000, slot: 'dinner' }), 800);
  assert.equal(prepTarget({ goalKcal: 2000, shares: { breakfast: 0, lunch: 60, dinner: 40 } }), 1200);
});

// One entry per day at the given hour, `days` days before 2027-02-01.
const meal = (days, hour, kcal) => ({
  at: new Date(2027, 1, 1 - days, hour).toISOString(), state: 'estimated', portion: 1, items: [item('x', 100, kcal)],
});
const now = new Date(2027, 1, 1, 12);
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

test('learned shares follow the last four weeks', () => {
  const meals = range(1, 20).flatMap((d) => [meal(d, 8, 200), meal(d, 13, 600), meal(d, 19, 200)]);
  meals.push(meal(40, 8, 9000), meal(0, 8, 9000));
  assert.deepEqual(learnedShares(meals, now), { breakfast: 20, lunch: 60, dinner: 20 });
  const thirds = range(1, 20).flatMap((d) => [meal(d, 8, 100), meal(d, 13, 100), meal(d, 19, 100)]);
  assert.equal(Object.values(learnedShares(thirds, now)).reduce((a, b) => a + b), 100);
});

test('a slot on less than a fifth of the days gets no share', () => {
  const meals = range(1, 20).map((d) => meal(d, 13, 500));
  meals.push(...range(1, 3).map((d) => meal(d, 8, 500)), ...range(1, 4).map((d) => meal(d, 19, 500)));
  assert.deepEqual(learnedShares(meals, now), { breakfast: 0, lunch: 83, dinner: 17 });
});

test('too little history gives no shares', () => {
  assert.equal(learnedShares(range(1, 13).map((d) => meal(d, 13, 500)), now), null);
  assert.equal(learnedShares(range(14, 22).map((d) => meal(d, 13, 500)), now), null);
  assert.ok(learnedShares(range(5, 14).map((d) => meal(d, 13, 500)), now));
  const waiting = range(1, 20).map((d) => ({ ...meal(d, 13, 500), state: 'waiting' }));
  assert.equal(learnedShares(waiting, now), null);
});

test('groups come from the table, else from the thresholds', () => {
  const group = (kcal100, protein100) => groupOf(item('Unbekannt', 100, kcal100, protein100), foods);
  assert.equal(groupOf(item('Testnudeln', 1, 10, 9), foods), 'side');
  assert.equal(groupOf(item('Testgemüse', 1, 500, 0), foods), 'veg');
  assert.equal(group(200, 10), 'protein');
  assert.equal(group(200, 9.9), 'side');
  assert.equal(group(201, 10), 'side');
  assert.equal(group(59, 2), 'veg');
  assert.equal(group(60, 2), 'side');
  assert.equal(group(null, null), 'side');
});

test('the limits of each direction, exactly ¾, 1 and 1¼', () => {
  const items = [pasta()];
  assert.deepEqual(grams(adapt(items, 300)), [300]);
  assert.deepEqual(grams(adapt(items, 500)), [500]);
  assert.equal(adapt(items, 400).changed, false);
  assert.equal(adapt(items, 300, 'lose').factor, 0.75);
  assert.equal(adapt(items, 500, 'gain').factor, 1.25);
});

test('much, little and nothing left', () => {
  const items = [pasta()];
  assert.deepEqual(grams(adapt(items, 2000, 'lose')), [400]);
  assert.deepEqual(grams(adapt(items, 2000, 'keep')), [500]);
  assert.deepEqual(grams(adapt(items, 2000, 'gain')), [500]);
  assert.deepEqual(grams(adapt(items, 100, 'lose')), [300]);
  assert.deepEqual(grams(adapt(items, 0, 'keep')), [300]);
  assert.deepEqual(grams(adapt(items, 100, 'gain')), [400]);
  assert.deepEqual(adapt(items, null), { items, factor: 1, changed: false });
});

test('only side dishes change, protein and vegetables stay', () => {
  const items = [tofu(), item('Testgemüse', 137, 100), pasta(300), item('Testöl', 10, 900)];
  const result = adapt(items, 600);
  assert.deepEqual(grams(result).slice(0, 2), [200, 137]);
  assert.ok(result.items[2].grams < 300 && result.items[3].grams < 10);
  assert.ok(sums(result.items).kcal >= 0.75 * sums(items).kcal);
  assert.equal(items[2].grams, 300);
});

test('an ingredient stays between half and one and a half', () => {
  const items = [tofu(1000), pasta(100)];
  assert.deepEqual(grams(adapt(items, 0)), [1000, 50]);
  assert.deepEqual(grams(adapt(items, 9999)), [1000, 150]);
  assert.equal(adapt([tofu()], 100).changed, false);
});

test('rounding to 5 g, below 20 g to 1 g, below 5 g to 0.1 g, never over a limit', () => {
  assert.deepEqual(grams(adapt([pasta(62)], 62 * 1.1)), [70]);
  assert.deepEqual(grams(adapt([pasta(18)], 18 * 0.8)), [14]);
  // 1.25 × 62 = 77.5: 80 would break the limit.
  assert.deepEqual(grams(adapt([pasta(62)], 999)), [75]);
  // 0.75 × 62 = 46.5: 45 would break the limit.
  assert.deepEqual(grams(adapt([pasta(62)], 0)), [50]);
  // A small amount stays within half of its own even after rounding.
  assert.deepEqual(grams(adapt([tofu(1000), pasta(3)], 9999)), [1000, 4.5]);
  assert.deepEqual(grams(adapt([tofu(1000), pasta(1)], 0)), [1000, 0.5]);
});

test('rounding never goes against the direction', () => {
  assert.ok(adapt([pasta(62)], 62.5).items[0].grams >= 62);
  assert.ok(adapt([pasta(63)], 62.5).items[0].grams <= 63);
  for (let start = 1; start <= 120; start += 1) {
    for (const [direction, min, max] of [['lose', 0.75, 1], ['keep', 0.75, 1.25], ['gain', 1, 1.25]]) {
      for (const target of [0, start * 0.9, start * 1.1, 999]) {
        const total = sums(adapt([pasta(start), pasta(start + 7)], target * 2, direction).items).kcal;
        const base = 2 * start + 7;
        assert.ok(total >= base * min - 1e-6 && total <= base * max + 1e-6, `${start} ${direction} ${target}`);
      }
    }
  }
});

test('scaling for several portions', () => {
  const items = [pasta(62), item('Testöl', 6, 900)];
  assert.deepEqual(scaleItems(items, 3).map((i) => i.grams), [185, 18]);
  assert.deepEqual(scaleItems(items, 1), items);
  assert.equal(items[0].grams, 62);
});

test('small amounts keep a decimal and, counted anew, their unit', () => {
  const spice = { ...item('Testgewürz', 0.6, 0), count: 2, unit: 'Prise' };
  assert.deepEqual(scaleItems([spice], 2)[0], { ...spice, grams: 1.2, count: 4 });
  assert.deepEqual(scaleItems([spice], 10)[0], { ...spice, grams: 6, count: 20 });
  assert.equal(scaleItems([item('Testöl', 1.4, 900)], 3)[0].grams, 4.2);
  assert.equal(scaleItems([item('Testöl', 2.3, 900)], 3)[0].grams, 7);
  // From 5 g on: whole grams as before, and the unit goes.
  const spoon = { ...item('Testöl', 12, 900), count: 1, unit: 'EL' };
  assert.deepEqual(scaleItems([spoon], 2)[0], { ...item('Testöl', 25, 900) });
  assert.deepEqual(mixPortions([spice], [spice], 1, 1)[0], { ...spice, grams: 1.2, count: 4 });
});

test('the default shares are the start values', () => {
  assert.deepEqual(DEFAULT_SHARES, { breakfast: 25, lunch: 35, dinner: 40 });
});

test('how many portions a fitted one is, to an eighth', () => {
  const dish = (grams) => [{ name: 'Testreis', grams, kcal100: 100, protein100: 2 }];
  assert.equal(portionFactor(dish(600), dish(750)), 1.25);
  assert.equal(portionFactor(dish(400), dish(430)), 1.125);
  assert.equal(portionFactor(dish(400), dish(405)), 1);
  assert.equal(portionFactor(dish(400), dish(400)), 1);
  assert.equal(portionFactor(dish(400), dish(300)), 0.75);
  assert.equal(portionFactor([], []), 1);
});

test('the pot: one’s own fitted portions and normal ones for others', () => {
  const item = (name, grams) => ({ name, grams, kcal100: 100, protein100: 2 });
  const normal = [item('Testreis', 100), item('Testöl', 10), item('Testfleisch', 150)];
  const mine = [item('Testreis', 135), item('Testöl', 13), item('Testfleisch', 150)];
  const grams = (own, others) => mixPortions(mine, normal, own, others).map((entry) => entry.grams);
  assert.deepEqual(mixPortions(mine, normal, 1, 0), mine);
  assert.deepEqual(grams(1, 1), [235, 25, 300]); // fitted and normal, not twice the fitted one
  assert.deepEqual(grams(3, 3), [705, 70, 900]);
  assert.deepEqual(grams(3, 0), scaleItems(mine, 3).map((entry) => entry.grams));
});
