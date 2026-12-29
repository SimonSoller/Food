import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  countUse, dishFromMeal, dishLike, editDish, myDishes, setUse, starterDishes, withStarters,
} from '../dishes.js';
import { createFoods } from '../foods.js';

const foods = createFoods([{ name: 'Testreis, roh', aliases: [], group: 'side', kcal100: 350, protein100: 7, carbs100: 78, fat100: 1 }]);
const starters = starterDishes([
  { id: 'starter-a', name: 'Reispfanne', minutes: 20, reheats: true, items: [{ name: 'Testreis, roh', grams: 80 }], steps: [], origin: 'starter' },
  { id: 'starter-b', name: 'Brei', minutes: 5, reheats: false, items: [], steps: [], origin: 'starter' },
], { foods, own: new Map() });
const meal = { name: 'Eintopf', portion: 0.5, items: [{ name: 'Testreis, roh', grams: 100, kcal100: 350 }] };

test('starter dishes get their values from the table', () => {
  assert.deepEqual([starters[0].items[0].kcal100, starters[0].items[0].from, starters[0].items[0].grams], [350, 'table', 80]);
});

test('a changed starter stands in for the original and is own', () => {
  const copy = editDish(starters[0], { name: 'Meine Reispfanne' });
  assert.deepEqual([copy.id, copy.origin, starters[0].origin], ['starter-a', 'own', 'starter']);
  assert.deepEqual(withStarters([copy], starters).map((dish) => dish.name), ['Meine Reispfanne', 'Brei']);
});

test('„Meine Gerichte“ holds own dishes and used starters only, by name', () => {
  const own = dishFromMeal(meal);
  const names = (usage) => myDishes(withStarters([own], starters), usage).map((dish) => dish.name);
  assert.deepEqual(names({}), ['Eintopf']);
  assert.deepEqual(names({ 'starter-a': { count: 0, rating: 0 } }), ['Eintopf']);
  assert.deepEqual(names({ 'starter-a': { count: 2 }, 'starter-b': { rating: -1 } }), ['Brei', 'Eintopf', 'Reispfanne']);
});

test('a dish of a meal is one portion at portion 1, and is found again', () => {
  const dish = dishFromMeal(meal);
  assert.deepEqual([dish.name, dish.origin, dish.steps, dish.items[0].grams], ['Eintopf', 'own', [], 100]);
  assert.notEqual(dish.items[0], meal.items[0]);
  assert.equal(dishLike([dish], meal), dish);
  assert.equal(dishLike([dish], { ...meal, items: [{ ...meal.items[0], grams: 120 }] }), null);
});

test('use is counted with its day, and can be put back', () => {
  const profile = { dishes: { x: { count: 1, rating: 1 } } };
  const next = countUse(profile, 'x', new Date(2027, 0, 5, 12));
  assert.deepEqual(next.dishes.x, { count: 2, rating: 1, last: '2027-01-05' });
  assert.deepEqual(countUse(next, 'y', new Date(2027, 0, 5)).dishes.y.count, 1);
  assert.deepEqual(setUse(next, 'x', profile.dishes.x), profile);
  assert.deepEqual(setUse(next, 'x', undefined).dishes, {});
});
