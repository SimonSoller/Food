import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { cleanProfile } from '../backup.js';
import { dietOf, excluded, foreignTerms, notEaten } from '../diet.js';
import { stepsAllowed } from '../dishes.js';
import { dishesTask, stepsTask } from '../tasks.js';

const json = (file) => JSON.parse(readFileSync(new URL(`../data/${file}`, import.meta.url)));
const dishes = json('dishes.json').dishes;
const foods = json('foods.json').foods;
const named = (name) => ({ name: '', items: [{ name }] });
const left = (term) => dishes.filter((dish) => !excluded(dish, [term])).map((dish) => dish.name);
const profile = (extra) => cleanProfile(extra);

test('of the 32 starters 20 are vegetarian and 12 vegan, the hyphen of „Linsen-Bolognese“ included', () => {
  assert.equal(left('vegetarisch').length, 20);
  assert.equal(left('vegan').length, 12);
  for (const name of ['Linseneintopf', 'Chili sin Carne', 'Nudeln mit Linsen-Bolognese', 'Tofu-Gemüse-Pfanne mit Reis']) {
    assert.ok(left('vegan').includes(name), name);
  }
  assert.equal(excluded(named('Linsen-Bolognese'), ['vegan']), false);
  for (const name of ['Bolognese', 'Bolognese mit Linsen und Hackfleisch', 'Linsen-Bolognese mit Hackfleisch', 'Käse-Wurst-Salat']) {
    assert.ok(excluded(named(name), ['vegetarisch']), name);
  }
});

test('everything in the food table that is plainly from an animal is out', () => {
  const group = (pattern) => foods.filter((food) => pattern.test(food.name)).map((food) => food.name);
  const flesh = group(/^(Schweine|Rinder|Rinds|Kalbs|Hähnchen|Puten|Enten|Lachs|Seelachs|Kabeljau|Forelle|Makrele|Matjes|Hering|Sardine|Thunfisch|Garnele|Surimi|Salami|Bacon|Kasseler|Corned|Frikadelle|Gyros|Fischstäbchen)|wurst$|würstchen$|schinken$/i)
    // Schweineohren is a pastry.
    .filter((name) => !/^Vegetarische|^Schweineohren$/.test(name));
  assert.ok(flesh.length > 60);
  const dairy = group(/^(Milch \d|Buttermilch|Butter$|Joghurt|Magerquark|Speisequark|Skyr|Gouda|Edamer|Emmentaler|Parmesan|Mozzarella|Feta|Brie|Camembert|Schlagsahne|Schmand|Ei, |Eigelb|Eiklar|Rührei|Spiegelei|Omelett|Honig$)/)
    // Fried or scrambled eggs with bacon or ham are not vegetarian, nor is a cream cake, for its gelatine.
    .filter((name) => !/Speck|Schinken|sahnetorte/.test(name));
  assert.ok(dairy.length > 25);
  for (const name of flesh) for (const term of ['vegetarisch', 'vegan']) assert.ok(excluded(named(name), [term]), `${term}: ${name}`);
  for (const name of dairy) {
    assert.ok(excluded(named(name), ['vegan']), name);
    assert.equal(excluded(named(name), ['vegetarisch']), false, name);
  }
});

test('a disliked word means that food: not its oil, not Leberkäse, not every soup', () => {
  const out = (term, name) => excluded(named(name), notEaten(profile({ dislikes: [term] })));
  assert.equal(out('Oliven', 'Olivenöl'), false);
  assert.ok(out('Oliven', 'Oliven, grün'));
  assert.ok(out('Olivenöl', 'Olivenöl'));
  assert.equal(out('Leber', 'Leberkäse'), false);
  assert.ok(out('Leber', 'Leberwurst'));
  assert.equal(out('Sellerie', 'Tomatensuppe'), false);
  assert.ok(out('Sellerie', 'Knollensellerie'));
  // Not tolerated, it stays as careful as before.
  assert.ok(excluded(named('Tomatensuppe'), notEaten(profile({ intolerances: ['Sellerie'] }))));
  assert.equal(left('Oliven').length, 32);
});

test('the diet is the first of what is not eaten, and counts beside words typed before', () => {
  assert.deepEqual(notEaten(profile({})), []);
  assert.deepEqual(notEaten(profile({ diet: 'vegan', dislikes: ['Pilze'], intolerances: ['Nüsse'] })), ['vegan', 'Pilze', 'Nüsse']);
  assert.deepEqual(notEaten(profile({ diet: 'vegetarian', intolerances: ['vegan'] })), ['vegetarisch', 'vegan']);
  assert.equal(profile({ diet: 'carnivore' }).diet, 'all');
  assert.deepEqual(['vegan', 'Veganerin', 'vegetarisch', 'Fleisch', 'vegane Wurst'].map(dietOf), ['vegan', 'vegan', 'vegetarian', null, null]);
});

test('requests say the diet as what it is, never as something not to use', () => {
  const dish = { name: 'Testtopf', items: [{ name: 'Testbrei', grams: 100 }] };
  for (const [term, word] of [['vegan', 'vegan'], ['vegetarisch', 'vegetarisch']]) {
    for (const { prompt } of [dishesTask({ count: 3, avoid: [term, 'Pilze'], kcal: 600 }), stepsTask(dish, [term, 'Pilze'])]) {
      assert.match(prompt, new RegExp(`^Ernährung: ${word}$`, 'm'));
      assert.match(prompt, new RegExp(`Alles ist ${word}: kein Fleisch, kein Fisch`));
      assert.match(prompt, /^Nicht verwenden: Pilze$/m);
      assert.doesNotMatch(prompt, /Unverträglich|Allergi/);
    }
    const alone = stepsTask(dish, [term]).prompt;
    assert.doesNotMatch(alone, /Nicht verwenden/);
  }
  assert.match(dishesTask({ count: 1, avoid: ['vegan', 'vegetarisch'] }).prompt, /kein Honig/);
  assert.doesNotMatch(dishesTask({ count: 1, avoid: ['vegan'], kcal: 600 }).prompt, /Fleisch oder Fisch 125 g|Käse 40/);
  assert.match(dishesTask({ count: 1, kcal: 600 }).prompt, /Fleisch oder Fisch 125 g/);
});

test('a dish of one\'s own that breaks the diet keeps what it does not hold of it', () => {
  const dish = { name: 'Testtopf', items: [{ name: 'Rinderhackfleisch, roh', grams: 100 }] };
  const terms = foreignTerms(dish, ['vegan', 'Pilze']);
  assert.ok(!terms.includes('vegan') && !terms.includes('Fleisch'));
  assert.ok(terms.includes('Milch') && terms.includes('Fisch') && terms.includes('Pilze'));
  const { prompt } = stepsTask(dish, terms);
  assert.doesNotMatch(prompt, /Alles ist vegan/);
  assert.ok(stepsAllowed(['Brate das Hackfleisch an.'], dish, ['vegan']));
  assert.ok(!stepsAllowed(['Rühre Butter unter.'], dish, ['vegan']));
  // A vegan dish keeps the diet as a whole.
  assert.deepEqual(foreignTerms({ name: 'Testbrei', items: [] }, ['vegan']), ['vegan']);
});

test('a Sushi-Bowl with something from plants is no fish, plain Sushi still is', () => {
  for (const name of ['Sushi-Bowl mit Tofu', 'Sushi Bowl mit Gemüse', 'Tofu-Sushi-Bowl', 'Sushibowl mit Tofu']) {
    assert.equal(excluded(named(name), ['vegetarisch']), false, name);
  }
  for (const name of ['Sushi', 'Sushi-Bowl', 'Sushi mit Tofu', 'Sushi-Bowl mit Lachs und Gemüse']) {
    assert.ok(excluded(named(name), ['vegetarisch']), name);
  }
  // The rest stays careful: a Sushi-Bowl usually has sesame.
  assert.ok(excluded(named('Sushi-Bowl mit Tofu'), ['Sesam']));
});

test('chickpeas, oats and lentils also where a dish does not name them', () => {
  const out = (term, names, expected = true) => {
    for (const name of names) assert.equal(excluded(named(name), [term]), expected, `${term}: ${name}`);
  };
  for (const term of ['Kichererbsen', 'Kichererbse']) out(term, ['Hummus', 'Falafel', 'Kichererbsen, Dose', 'Kichererbsenmehl']);
  for (const term of ['Haferflocken', 'Hafer']) {
    out(term, ['Porridge', 'Müsli', 'Granola', 'Overnight Oats', 'Oatmeal', 'Haferflocken', 'Haferdrink', 'Müsliriegel']);
  }
  for (const term of ['Linsen', 'Linse']) out(term, ['Dal', 'Rotes Dhal', 'Linsensuppe', 'Linsen-Bolognese']);
  out('Linsen', ['Dalmatiner Eintopf', 'Hummus', 'Porridge'], false);
  out('Haferflocken', ['Hummus', 'Dal'], false);
  out('Kichererbsen', ['Erbsen', 'Dal'], false);
});
