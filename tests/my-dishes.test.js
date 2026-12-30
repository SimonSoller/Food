import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  countUse, dishFromMeal, dishLike, editDish, likedNames, myDishes, namesForAi, newIdeas, staleIdeas, setUse, starterDishes, withStarters,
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

test('new ideas: nothing excluded, no name twice, origin „idea“', () => {
  const sources = { foods: createFoods([]), own: new Map() };
  const raw = (name, ...parts) => ({
    name, why: 'Passt.', minutes: 10, reheats: false, steps: [],
    items: parts.map((part) => ({ name: part, grams: 100, kcal100: 100, protein100: 5, carbs100: 1, fat100: 1 })),
  });
  const answer = [raw('Reispfanne', 'Reis'), raw('Nusspfanne', 'Walnüsse'), raw('Alter Eintopf', 'Lauch'),
    raw('reispfanne', 'Reis'), raw('Gemüsepfanne', 'Zucchini')];
  const found = newIdeas(answer, { dishes: [{ name: 'alter eintopf' }], terms: ['Nüsse'], sources });
  assert.deepEqual(found.map((dish) => [dish.name, dish.origin, dish.items[0].from]),
    [['Reispfanne', 'idea', 'ai'], ['Gemüsepfanne', 'idea', 'ai']]);
  assert.ok(found[0].id && found[0].id !== found[1].id);
});

test('the names of liked and cooked dishes, the most cooked first, never a disliked one', () => {
  const dishes = ['a', 'b', 'c', 'd'].map((id) => ({ id, name: id.toUpperCase() }));
  const usage = { a: { rating: 1 }, b: { count: 3 }, c: { count: 9, rating: -1 } };
  assert.deepEqual(likedNames(dishes, usage), ['B', 'A']);
});

test('at most 20 names go to the AI: liked first, then ideas and starters, never an own dish nobody uses', () => {
  const dish = (id, origin, extra) => ({ id, name: id, origin, items: [], ...extra });
  const dishes = [
    dish('mine-liked', 'own'), dish('mine-secret', 'own'), dish('mine-disliked', 'own'),
    ...Array.from({ length: 30 }, (_, i) => dish(`idea-${i}`, 'idea', { createdAt: i })),
    dish('starter-x', 'starter'), dish('Nusskuchen', 'starter'),
  ];
  const usage = { 'mine-liked': { rating: 1 }, 'mine-disliked': { rating: -1 }, 'starter-x': { rating: -1 } };
  const { known, notThese } = namesForAi(dishes, usage, ['Nüsse']);
  assert.deepEqual(known, ['mine-liked']);
  assert.equal(known.length + notThese.length, 20);
  assert.deepEqual(notThese.slice(0, 3), ['starter-x', 'idea-29', 'idea-28']);
  assert.ok(!notThese.some((name) => name.startsWith('mine-') || name === 'Nusskuchen'));
});

test('an idea whose steps name something excluded is rejected', () => {
  const raw = (name, step) => ({
    name, why: '', minutes: 10, reheats: false, steps: ['Alles anbraten.', step],
    items: [{ name: 'Zucchini', grams: 100, kcal100: 20, protein100: 1, carbs100: 1, fat100: 0 }],
  });
  const found = newIdeas([raw('A', 'Mit Sahne verfeinern.'), raw('B', 'Mit Salz abschmecken.')],
    { dishes: [], terms: ['Laktose'], sources: { foods: createFoods([]), own: new Map() }, now: 5 });
  assert.deepEqual(found.map((dish) => [dish.name, dish.createdAt]), [['B', 5]]);
});

test('only the oldest unused ideas beyond 60 go, never one in use', () => {
  const ideas = Array.from({ length: 65 }, (_, i) => ({ id: `i${i}`, origin: 'idea', createdAt: i }));
  const dishes = [{ id: 'old-own', origin: 'own' }, ...[...ideas].reverse()];
  const usage = { i0: { count: 1 }, i1: { rating: 1 }, i2: { rating: -1 } };
  assert.deepEqual(staleIdeas(dishes, usage, new Set(['i3'])), ['i2', 'i4', 'i5']);
  assert.deepEqual(staleIdeas(dishes.slice(0, 50), {}, new Set()), []);
});
