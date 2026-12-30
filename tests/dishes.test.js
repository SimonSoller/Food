import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFoods } from '../foods.js';
import { sums } from '../nutrition.js';
import { adaptPortion } from '../portions.js';
import { excluded } from '../suggest.js';

const read = (name) => JSON.parse(readFileSync(new URL(`../data/${name}`, import.meta.url), 'utf8'));
const foods = createFoods(read('foods.json').foods);
const { dishes } = read('dishes.json');

// The dishes store only name and grams; the values come from the table.
const filled = (dish) => dish.items.map((item) => ({ ...foods.find(item.name), ...item }));
// Breakfasts and snacks may be smaller than a main dish.
const LIGHT = ['starter-ruehrei-brot', 'starter-porridge', 'starter-overnight-oats', 'starter-quark-obst'];

test('24 starter dishes with unique ids and names and the fields of a dish', () => {
  assert.equal(dishes.length, 24);
  assert.equal(new Set(dishes.map((dish) => dish.id)).size, 24);
  assert.equal(new Set(dishes.map((dish) => dish.name)).size, 24);
  for (const dish of dishes) {
    assert.deepEqual(Object.keys(dish), ['id', 'name', 'minutes', 'reheats', 'items', 'steps', 'origin']);
    assert.match(dish.id, /^starter-[a-z-]+$/);
    assert.equal(dish.origin, 'starter');
    assert.equal(typeof dish.reheats, 'boolean');
    assert.ok(Number.isInteger(dish.minutes) && dish.minutes > 0, dish.id);
  }
});

test('every ingredient is found in the table without a hint', () => {
  for (const dish of dishes) {
    for (const item of dish.items) {
      assert.deepEqual(Object.keys(item), ['name', 'grams']);
      assert.ok(foods.find(item.name), `${dish.id}: ${item.name}`);
      assert.ok(item.grams > 0 && item.grams <= 400, `${dish.id}: ${item.name}`);
    }
  }
});

test('one portion has sensible calories and protein', () => {
  for (const dish of dishes) {
    const { kcal, protein } = sums(filled(dish));
    const min = LIGHT.includes(dish.id) ? 350 : 500;
    assert.ok(kcal >= min && kcal <= 800, `${dish.id}: ${Math.round(kcal)} kcal`);
    assert.ok(protein >= 25 && protein <= 60, `${dish.id}: ${Math.round(protein)} g`);
  }
});

test('enough dishes to cook ahead and quick ones', () => {
  assert.ok(dishes.filter((dish) => dish.reheats).length >= 8);
  assert.ok(dishes.filter((dish) => dish.minutes <= 20).length >= 4);
});

test('steps are short and name no amounts', () => {
  for (const dish of dishes) {
    assert.ok(dish.steps.length >= 3 && dish.steps.length <= 7, dish.id);
    for (const step of dish.steps) assert.doesNotMatch(step, /\d\s*(g|kg|ml|kcal)(?!\p{L})/u, dish.id);
  }
});

test('every portion can be made smaller and larger within the limits', () => {
  for (const dish of dishes) {
    const items = filled(dish);
    const factor = (direction, target) => adaptPortion(items, { target, direction, foods }).factor;
    for (const direction of ['lose', 'keep']) {
      const small = factor(direction, 1);
      assert.ok(small >= 0.75 - 1e-9 && small < 0.9, `${dish.id} ${direction}: ${small}`);
    }
    for (const direction of ['keep', 'gain']) {
      const large = factor(direction, 1e5);
      assert.ok(large <= 1.25 + 1e-9 && large > 1.1, `${dish.id} ${direction}: ${large}`);
    }
    assert.equal(factor('lose', 1e5), 1, dish.id);
    assert.equal(factor('gain', 1), 1, dish.id);
  }
});

test('at least 8 dishes stay for each common exclusion', () => {
  for (const term of ['Fleisch', 'Schwein', 'Fisch', 'Gluten', 'Laktose', 'Nüsse', 'Ei']) {
    const left = dishes.filter((dish) => !excluded(dish, [term])).length;
    assert.ok(left >= 8, `${term}: ${left}`);
  }
});

test('the steps of the starters exclude no dish that its ingredients would not, but for „Hackfleisch“ and pork', () => {
  const terms = ['Pilze', 'Fisch', 'Meeresfrüchte', 'Nüsse', 'Erdnüsse', 'Sesam', 'Sellerie', 'Senf', 'Soja', 'Laktose', 'Käse',
    'Gluten', 'Ei', 'Honig', 'Gelatine', 'Schwein', 'Rind', 'Huhn', 'Geflügel', 'Fleisch', 'vegetarisch', 'vegan'];
  const found = [];
  for (const term of terms) {
    for (const dish of dishes) {
      if (!excluded(dish, [term]) && dish.steps.some((step) => excluded({ name: step, items: [] }, [term]))) {
        found.push(`${term}: ${dish.name}`);
      }
    }
  }
  // A step says just „Hackfleisch“, which may be pork; the ingredients say beef.
  assert.deepEqual(found, ['Schwein: Chili con Carne', 'Schwein: Spaghetti Bolognese']);
});
