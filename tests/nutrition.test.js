import test from 'node:test';
import assert from 'node:assert/strict';
import { createFoods } from '../foods.js';
import {
  PORTIONS, addItem, ownValues, plausible, rememberedMeal, removeItem, resolveItem, setItem, setPortion, sums, stepPortion } from '../nutrition.js';

const item = (name, grams, kcal100, protein100, extra = {}) => ({
  name, grams, kcal100, protein100, carbs100: null, fat100: null, from: 'ai', ...extra,
});
const meal = (extra = {}) => ({
  id: 'm1', at: '2027-01-05T12:00:00+01:00', source: 'text', input: 'Testessen', name: 'Testessen', portion: 1,
  items: [item('Testbrei', 200, 100, 10)], assumption: 'Annahme', state: 'estimated', byHand: false, favorite: false,
  photo: null, ...extra,
});
const entry = (name, kcal100, protein100) => ({ name, aliases: ['Brei'], group: 'side', kcal100, protein100, carbs100: 20, fat100: 2 });
const foods = createFoods([entry('Testbrei, roh', 350, 12), entry('Testbrei, gekocht', 120, 4)]);
const none = new Map();
const raw = (extra = {}) => ({ name: 'Fantasiebrot', grams: 100, kcal100: 250, protein100: 8, carbs100: 45, fat100: 3, ...extra });
const freeze = (value) => {
  Object.values(value).forEach((v) => v && typeof v === 'object' && freeze(v));
  return Object.freeze(value);
};

test('sums are unrounded, follow the portion and count unknown values as 0', () => {
  const items = [item('A', 150, 101, 3.3, { carbs100: 10, fat100: 1 }), item('B', 50, null, null)];
  const sum = sums(items, 0.5);
  assert.equal(sum.kcal, 75.75);
  assert.ok(Math.abs(sum.protein - 2.475) < 1e-9);
  assert.equal(sum.carbs, 7.5);
  assert.equal(sum.fat, 0.75);
  assert.deepEqual(sums([]), { kcal: 0, protein: 0, carbs: 0, fat: 0 });
  assert.deepEqual(PORTIONS, [0.5, 1, 1.5, 2]);
});

test('plausibility holds exactly at the limits and fails just beyond', () => {
  const ok = (kcal100, protein100) => plausible({ kcal100, protein100 });
  assert.ok(ok(0, 0));
  assert.ok(ok(900, 100));
  assert.ok(!ok(900.1, 10));
  assert.ok(!ok(-0.1, 0));
  assert.ok(!ok(500, 100.1));
  assert.ok(!ok(100, -1));
  assert.ok(ok(395, 100)); // 400 kcal of protein, 5 of rounding
  assert.ok(!ok(394.9, 100));
  for (const bad of [NaN, Infinity, null, undefined, '100']) {
    assert.ok(!ok(bad, 1));
    assert.ok(!ok(100, bad));
  }
});

test('the own correction wins over the table, the table over the AI', () => {
  const own = new Map([['testbrei', { kcal100: 80, protein100: 2, carbs100: null, fat100: null }]]);
  assert.deepEqual(resolveItem(raw({ name: 'Testbrei' }), { foods, own }), item('Testbrei', 100, 80, 2, { from: 'hand' }));
  assert.deepEqual(resolveItem(raw({ name: 'Brei', kcal100: 130 }), { foods, own: none }),
    item('Brei', 100, 120, 4, { from: 'table', carbs100: 20, fat100: 2 }));
  assert.equal(resolveItem(raw({ name: 'Brei', kcal100: 330 }), { foods, own: none }).kcal100, 350);
  assert.deepEqual(resolveItem(raw(), { foods, own: none }), item('Fantasiebrot', 100, 250, 8, { carbs100: 45, fat100: 3 }));
});

test('an implausible AI value makes the ingredient unsure', () => {
  assert.deepEqual(resolveItem(raw({ kcal100: 2000 }), { foods, own: none }),
    item('Fantasiebrot', 100, null, null, { unsure: true }));
  const odd = resolveItem(raw({ carbs100: -1, fat100: NaN, grams: -5 }), { foods, own: none });
  assert.equal(odd.carbs100, null);
  assert.equal(odd.fat100, null);
  assert.equal(odd.grams, 0);
});

test('own values come from items changed by hand, the newest meal wins', () => {
  const hand = (kcal) => item('Grüner Brei', 10, kcal, 1, { from: 'hand' });
  const own = ownValues([
    meal({ at: '2027-01-06T08:00:00+01:00', items: [hand(70)] }),
    meal({ at: '2027-01-04T08:00:00+01:00', items: [hand(60)] }),
    meal({ at: '2027-01-07T08:00:00+01:00', items: [item('Gruener Brei', 10, 99, 1), item('Leer', 10, null, null, { from: 'hand' })] }),
  ]);
  assert.deepEqual([...own], [['gruener brei', { kcal100: 70, protein100: 1, carbs100: null, fat100: null }]]);
});

test('the last corrected or checked meal with the same input is remembered', () => {
  const meals = [
    meal({ at: '2027-01-01T08:00:00+01:00', byHand: true, name: 'Alt' }),
    meal({ at: '2027-01-02T08:00:00+01:00', state: 'checked', name: 'Geprüft' }),
    meal({ at: '2027-01-03T08:00:00+01:00', name: 'Nur geschätzt' }),
    meal({ at: '2027-01-04T08:00:00+01:00', byHand: true, state: 'waiting', items: [], name: 'Wartet' }),
  ];
  const found = rememberedMeal(meals, '  TESTESSEN! ');
  assert.equal(found.name, 'Geprüft');
  assert.deepEqual(Object.keys(found), ['name', 'items', 'assumption', 'state']);
  // What was adjusted by hand stays so, a name alone as a name alone.
  assert.equal(rememberedMeal([meals[0]], 'testessen').byHand, true);
  const named = rememberedMeal([meal({ byHand: true, nameOnly: true })], 'testessen');
  assert.deepEqual([named.byHand, named.nameOnly, named.state], [true, true, undefined]);
  assert.notEqual(found.items[0], meals[1].items[0]);
  assert.equal(rememberedMeal(meals, 'anderes'), null);
  assert.equal(rememberedMeal([meal({ input: '', byHand: true })], ''), null);
});

test('changes by hand mark the meal and never touch the original', () => {
  const original = freeze(meal({ state: 'waiting', review: { before: {}, reason: 'x' }, items: [item('A', 100, 100, 5, { unsure: true })] }));
  const grams = setItem(original, 0, { grams: 150, kcal100: 100 });
  assert.equal(grams.byHand, true);
  assert.equal(grams.state, 'estimated');
  assert.ok(!('review' in grams));
  assert.equal(grams.items[0].from, 'ai');
  assert.equal(grams.items[0].unsure, true);
  const value = setItem(original, 0, { kcal100: 110 });
  assert.equal(value.items[0].from, 'hand');
  assert.ok(!('unsure' in value.items[0]));
  assert.equal(setPortion(original, 2).portion, 2);
  assert.equal(setPortion(meal({ state: 'checked' }), 2).state, 'checked');
  assert.equal(addItem(original, { name: 'B', grams: 5, kcal100: 1, protein100: 0 }).items[1].from, 'hand');
  assert.equal(addItem(original, item('B', 5, 1, 0, { from: 'table' })).items[1].from, 'table');
  assert.deepEqual(removeItem(original, 0).items, []);
  for (const next of [setPortion(original, 1), addItem(original, item('B', 1, 1, 0)), removeItem(original, 9)]) {
    assert.equal(next.byHand, true);
  }
});

test('a portion goes in eighths from ⅛ to 4, or to what is there', () => {
  assert.deepEqual([stepPortion(1, 1), stepPortion(1, -1)], [1.125, 0.875]);
  assert.deepEqual([stepPortion(0.125, -1), stepPortion(4, 1)], [0.125, 4]);
  assert.deepEqual([stepPortion(0.7, 1), stepPortion(0.7, -1)], [0.75, 0.625]);
  assert.deepEqual([stepPortion(0.625, 1, 0.7), stepPortion(0.7, 1, 0.7)], [0.7, 0.7]);
  assert.equal(stepPortion(0.1, -1, 0.1), 0.1);
  assert.equal(stepPortion(6, 1), 6); // from older data: not cut down by „+“
});
