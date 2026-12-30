// The smaller decisions found by an independent review.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanProfile, makeBackup, readBackup } from '../backup.js';
import { fitting } from '../check.js';
import { newDish, newIdeas, stepsAllowed } from '../dishes.js';
import { createFoods } from '../foods.js';
import { sameItem } from '../nutrition.js';
import { suggestions } from '../suggest.js';
import { stepsTask } from '../tasks.js';
import { context } from '../ui/fit.js';

const item = (name, grams = 100) => ({ name, grams, kcal100: 200, protein100: 10, carbs100: 20, fat100: 5 });

test('an ingredient is the same only with its name, grams and values', () => {
  assert.ok(sameItem(item('Testbrei'), { ...item('Testbrei'), from: 'hand' }));
  for (const other of [item('Anders'), item('Testbrei', 120), { ...item('Testbrei'), kcal100: 1 }, undefined]) {
    assert.ok(!sameItem(other, item('Testbrei')));
  }
});

const answer = (why) => [{
  name: 'Tomatennudeln', why, minutes: 20, reheats: true, steps: ['Kochen.'], items: [item('Nudeln, roh')],
}];
const sources = { foods: createFoods([]), own: new Map() };

test('a sentence about an idea that names what is not eaten is left out', () => {
  const ideas = (why) => newIdeas(answer(why), { dishes: [], terms: ['Parmesan'], sources, now: 1 });
  assert.equal(ideas('Mit Parmesan besonders würzig.')[0].why, '');
  assert.equal(ideas('Schön tomatig.')[0].why, 'Schön tomatig.');
});

test('suggested steps may name nothing that is not eaten, unless the dish holds it itself', () => {
  const dish = { name: 'Testpfanne', items: [item('Testgemüse')] };
  assert.ok(stepsAllowed(['Anbraten.'], dish, ['Parmesan']));
  assert.ok(!stepsAllowed(['Anbraten.', 'Parmesan darüber reiben.'], dish, ['Parmesan']));
  assert.ok(!stepsAllowed(['Mit Sahne ablöschen.'], dish, ['Laktose']));
  const own = { name: 'Testpfanne', items: [item('Sahne')] };
  assert.ok(stepsAllowed(['Mit Sahne ablöschen.'], own, ['Laktose']));
  // „Hackfleisch“ means the beef of the dish.
  const chili = { name: 'Chili', items: [item('Rinderhackfleisch, roh')] };
  assert.ok(stepsAllowed(['Hackfleisch anbraten.'], chili, ['Schwein']));
  assert.ok(!stepsAllowed(['Speck anbraten.'], chili, ['Schwein']));
});

test('steps are asked with the list of what must not be used', () => {
  const dish = { name: 'Testpfanne', items: [item('Testgemüse')] };
  assert.match(stepsTask(dish, ['Pilze', 'Nüsse']).prompt, /Nicht verwenden: Pilze; Nüsse[^]*kommt nirgends vor/);
  assert.doesNotMatch(stepsTask(dish).prompt, /Nicht verwenden/);
});

test('a dish without ingredients or without a name is never suggested', () => {
  const ctx = { profile: cleanProfile(null), now: new Date(), pantry: [] };
  const own = (fields) => newDish({ name: 'Testgericht', items: [item('Testbrei')], ...fields });
  assert.deepEqual(suggestions([newDish(), own({ items: [] }), own({ name: ' ' })], ctx), []);
  assert.equal(suggestions([own()], ctx).length, 1);
});

test('the protein of a suggestion is the share of its meal', () => {
  const profile = cleanProfile({ goal: { kcal: 2000, protein: 100, direction: 'keep' } });
  const meals = [{ id: 'm1', at: '2027-01-05T08:00:00', state: 'estimated', portion: 1, items: [item('Testbrei', 200)] }];
  const app = { state: { meals, profile, fridge: null } };
  const now = new Date(2027, 0, 5, 12);
  // 80 g are left for lunch (35) and dinner (40).
  assert.equal(Math.round(context(app, { slot: 'lunch', prep: false }, now).restProtein), 37);
  assert.equal(Math.round(context(app, { slot: 'dinner', prep: false }, now).restProtein), 80);
  assert.equal(Math.round(context(app, { slot: 'lunch', prep: true }, now).restProtein), 35);
});

test('the pictures of one check stay under 14 MB; what does not fit waits', () => {
  const meal = (ref, ...megabytes) => ({ ref, images: megabytes.map((n) => 'a'.repeat(n * 1_000_000)) });
  const sent = fitting([meal(1, 4, 4), meal(2, 7), meal(3), meal(4, 6), meal(5, 1)]);
  assert.deepEqual(sent.map((m) => m.ref), [1, 3, 4]);
});

test('that a name was given by hand is kept in the backup', () => {
  const meal = {
    id: 'm1', at: '2027-01-05T12:00:00+01:00', source: 'text', input: 'x', name: 'Mein Name', portion: 1,
    items: [], assumption: '', state: 'estimated', byHand: true, named: true, favorite: false, photo: null,
  };
  const data = { meals: [meal], dishes: [], prepared: [], profile: cleanProfile(null) };
  assert.equal(readBackup(JSON.stringify(makeBackup(data, new Date()))).data.meals[0].named, true);
});
