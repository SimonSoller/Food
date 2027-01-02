import assert from 'node:assert/strict';
import { test } from 'node:test';
import { applyChecks, snapshot } from '../check.js';
import { createFoods } from '../foods.js';
import { byName, learnWeight, putFood, rememberFood, removeFood, unlearnWeight } from '../mine.js';
import { resolveItem, setItem, sourcesOf } from '../nutrition.js';
import { adaptPortion, scaleItems } from '../portions.js';
import { parseSimple } from '../simple.js';
import { amountText, measure, UNITS, weightOf } from '../units.js';

// Invented foods with invented weights.
const food = (name, units, extra = {}) => ({
  name, aliases: [], group: 'side', kcal100: 200, protein100: 10, carbs100: 20, fat100: 5, ...(units && { units }), ...extra,
});
const table = [
  food('Mischbrot', { Scheibe: 45, Portion: 45 }),
  food('Toastbrot', { Scheibe: 25 }),
  food('Banane', { Stück: 120 }),
  food('Apfel', { Stück: 150 }, { aliases: ['Äpfel'] }),
  food('Ei', { Stück: 55 }, { aliases: ['Eier'] }),
  food('Magerquark', { EL: 30, Becher: 250, Portion: 200 }),
  food('Milch 3,5 %', { Glas: 250, Tasse: 150, Portion: 200 }),
  food('Haferflocken', { EL: 10, Portion: 40 }),
  food('Zucker', { TL: 5, EL: 15 }),
  food('Walnüsse', { Handvoll: 30, Stück: 5 }, { aliases: ['Nüsse'] }),
  food('Kakaopulver', { TL: 4 }),
  food('Eis', { Kugel: 60 }),
  food('Knoblauch', { Zehe: 4 }),
  food('Salami', { Scheibe: 10, Blatt: 8 }),
  food('Reis, roh', { Portion: 70 }, { aliases: ['Reis'], kcal100: 350 }),
  food('Reis, gekocht', { Portion: 180 }, { aliases: ['Reis'], kcal100: 130 }),
  food('Nudeln und Soße', { Teller: 350, Portion: 350 }),
  food('Nudeln, gekocht', { Portion: 200 }),
  food('Sojasoße', { EL: 12 }),
  food('Brot mit Ei', { Scheibe: 100 }),
  food('Käse', { Scheibe: 25 }),
  food('Gouda', { Scheibe: 30, Portion: 30 }),
  food('Große Bohnen', { Portion: 100 }),
  food('Testpulver'),
  food('Testpaella', { Portion: 400, Teller: 450 }),
  food('Testwurstteller', { Portion: 350 }),
  food('Testriegelchen', { Riegel: 20 }),
  food('Testsaft', { Glas: 300, Portion: 300 }),
  food('Testgarbe', { Zehe: 4, Portion: 150 }),
];
const foods = createFoods(table);
const read = (text, mine = []) => parseSimple(text, { foods, mine: byName(mine) });
const said = (text, mine) => read(text, mine)?.map(({ name, grams, count, unit }) => (unit
  ? `${count} ${unit} ${name} ${grams}` : `${name} ${grams}`)) ?? null;

test('simple entries: numbers, sizes, units and whole names', () => {
  const cases = {
    'Banane': ['1 Stück Banane 120'],
    'eine Banane': ['1 Stück Banane 120'],
    '2 Scheiben Mischbrot': ['2 Scheibe Mischbrot 90'],
    'Mischbrot': ['1 Portion Mischbrot 45'],
    '2 Mischbrot': ['2 Scheibe Mischbrot 90'],
    '3 Eier': ['3 Stück Ei 165'],
    'zwölf Walnüsse': ['12 Stück Walnüsse 60'],
    'eine Handvoll Nüsse': ['1 Handvoll Walnüsse 30'],
    '1 Hand voll Nüsse': ['1 Handvoll Walnüsse 30'],
    '2 Kugeln Eis': ['2 Kugel Eis 120'],
    '2 Eis': ['2 Kugel Eis 120'],
    '3 Zehen Knoblauch': ['3 Zehe Knoblauch 12'],
    '½ Banane': ['0.5 Stück Banane 60'],
    '1/2 Banane': ['0.5 Stück Banane 60'],
    '1½ Äpfel': ['1.5 Stück Apfel 225'],
    '1 1/2 Äpfel': ['1.5 Stück Apfel 225'],
    '1,5 Becher Magerquark': ['1.5 Becher Magerquark 375'],
    'eineinhalb Bananen': ['1.5 Stück Banane 180'],
    'anderthalb Scheiben Toastbrot': ['1.5 Scheibe Toastbrot 37.5'],
    'eine halbe Banane': ['0.5 Stück Banane 60'],
    'ein halbes Glas Milch 3,5 %': ['0.5 Glas Milch 3,5 % 125'],
    'halber Apfel': ['0.5 Stück Apfel 75'],
    'ein großer Apfel': ['1.3 Stück Apfel 195'],
    '2 kleine Bananen': ['1.5 Stück Banane 180'],
    'ein kleines Glas Milch 3,5 %': ['0.75 Glas Milch 3,5 % 187.5'],
    '1 Tasse große Bohnen': null,
    'Große Bohnen': ['1 Portion Große Bohnen 100'],
    '2 EL Haferflocken': ['2 EL Haferflocken 20'],
    '2EL Haferflocken': ['2 EL Haferflocken 20'],
    '1 Esslöffel Zucker, 2 Teelöffel Zucker': ['1 EL Zucker 15', '2 TL Zucker 10'],
    '2 Stk. Banane': ['2 Stück Banane 240'],
    'Milch 3,5 %': ['1 Portion Milch 3,5 % 200'],
    '2 Gläser Milch 3,5 %': ['2 Glas Milch 3,5 % 500'],
    'Nudeln und Soße': ['1 Portion Nudeln und Soße 350'],
    '1 Teller Nudeln und Soße und eine Banane.': ['1 Teller Nudeln und Soße 350', '1 Stück Banane 120'],
    'Brot mit Ei': null,
    '1 Scheibe Brot mit Ei': ['1 Scheibe Brot mit Ei 100'],
    'Reis, gekocht': ['1 Portion Reis, gekocht 180'],
    'Banane, Apfel; 2 Eier + 1 Scheibe Mischbrot & Sojasoße 1': null,
    'Banane, Apfel; 2 Eier + 1 Scheibe Mischbrot\n3 EL Sojasoße': [
      '1 Stück Banane 120', '1 Stück Apfel 150', '2 Stück Ei 110', '1 Scheibe Mischbrot 45', '3 EL Sojasoße 36'],
    'Banane, und Apfel,': ['1 Stück Banane 120', '1 Stück Apfel 150'],
    '250 g Magerquark, 1 Banane': ['Magerquark 250', '1 Stück Banane 120'],
    '250 g Magerquark, 30g Haferflocken und 0,2 kg Reis, gekocht.': ['Magerquark 250', 'Haferflocken 30', 'Reis, gekocht 200'],
    '250 g Magerquark 30 g Haferflocken': ['Magerquark 250', 'Haferflocken 30'],
    '0,5 l Milch 3,5 %': ['Milch 3,5 % 500'],
    '200 ml Milch 3,5 %': ['Milch 3,5 % 200'],
    '100 g Testpulver': ['Testpulver 100'],
  };
  for (const [text, parts] of Object.entries(cases)) assert.deepEqual(said(text), parts, text);
});

test('simple entries: nothing is guessed', () => {
  const texts = [
    '', ' , ', 'Zauberkraut', 'Banane und Zauberkraut', 'etwas Zucker', 'ein paar Nüsse', 'ein bisschen Zucker', 'Banane mit Apfel',
    'Reis', '2 Portionen Reis', '100 g Reis', // raw or cooked
    'Testpulver', '2 Testpulver', '1 Scheibe Testpulver', // no weight
    '1 Dose Banane', '2 Scheiben Apfel', 'Zucker', '2 Zucker', '2 Salami', // no weight for the unit, or two of them
    'etwa 100 g Butter', '1.000 g Magerquark', '1.5 Bananen', '0 Bananen', '101 Bananen', '50 Becher Magerquark',
    '0 g Banane', '6 kg Banane', 'Banane 2', 'Cola 330 ml Banane', 'Banane 100 g Apfel',
    '2x Banane', 'eine Banane Apfel', 'Scheibe', '2', 'zwei Stück', 'Mischbrot, Scheibe', 'ich hatte eine Banane',
    'Käse, Gouda', '2 Scheiben Käse, Gouda', // one food or two
    'halbe Stunde', '3 große', 'gestern Banane',
  ];
  for (const text of texts) assert.equal(read(text), null, JSON.stringify(text));
  assert.equal(read(Array(40).fill('Banane').join(', ')), null);
  assert.equal(read(`${'Banane, '.repeat(29)}Zauberkraut`), null, 'and soon given up');
});

test('simple entries: the amount behind the name, only with a unit and only where it is certain', () => {
  const cases = {
    'Magerquark 250 g': ['Magerquark 250'],
    'Magerquark 250g, Banane 1 Stück': ['Magerquark 250', '1 Stück Banane 120'],
    'Milch 3,5 % 200 ml': ['Milch 3,5 % 200'],
    'Mischbrot 2 Scheiben und Eier 2 Stück': ['2 Scheibe Mischbrot 90', '2 Stück Ei 110'],
    'Äpfel 1 1/2 Stück': ['1.5 Stück Apfel 225'],
    'Reis, gekocht 200 g': ['Reis, gekocht 200'],
    'Magerquark 250 g Haferflocken 30 g': null,
    'Magerquark 250 g, Haferflocken 30 g': ['Magerquark 250', 'Haferflocken 30'],
  };
  for (const [text, parts] of Object.entries(cases)) assert.deepEqual(said(text), parts, text);
  const unsure = [
    'Eier 2', 'Milch 1,5', 'Käse 45 % 30 g', 'Banane Stück', 'Zauberkraut 50 g', 'Magerquark 250 g Banane', 'Banane 0 g',
    '2 Becher Magerquark 200 g', '200 g Magerquark 1 Becher', 'Magerquark 250 g 30 g', 'Banane, 100 g', 'Banane\n100 g',
    'Apfel 2 Scheiben', 'ich hatte Banane 100 g',
  ];
  for (const text of unsure) assert.equal(read(text), null, JSON.stringify(text));
});

test('simple entries: the own foods come first, with their weights, and the table fills in', () => {
  const mine = [
    { id: 'f1', name: 'Testriegel', kcal100: 400, units: { Stück: 45 } },
    { id: 'f2', name: 'Mischbrot', units: { Scheibe: 60 } },
    { id: 'f3', name: 'Reis', kcal100: 150, units: { Portion: 100 } },
    { id: 'f4', name: 'Fantasiemus', units: { Glas: 100 } },
    { id: 'f5', name: 'Testpulver', units: { Portion: 30 } },
    { id: 'f6', name: 'Morgenbrei und Apfel', kcal100: 90, units: { Portion: 300 } },
  ];
  assert.deepEqual(said('2 Testriegel', mine), ['2 Stück Testriegel 90']);
  assert.deepEqual(said('2 Scheiben Mischbrot', mine), ['2 Scheibe Mischbrot 120']);
  assert.deepEqual(said('Mischbrot', mine), ['1 Portion Mischbrot 45'], 'the weight it lacks comes from the table');
  assert.deepEqual(said('Reis', mine), ['1 Portion Reis 100']);
  assert.deepEqual(said('Testpulver', mine), ['1 Portion Testpulver 30']);
  assert.deepEqual(said('Morgenbrei und Apfel', mine), ['1 Portion Morgenbrei und Apfel 300']);
  assert.equal(said('1 Glas Fantasiemus', mine), null, 'no values anywhere');
  assert.equal(said('Testriegel Schoko', mine), null, 'whole names only');
});

test('grams: own weight, then grams, then the table, then the estimate', () => {
  const raw = { grams: 70, count: 2, unit: 'Scheibe' };
  assert.deepEqual(measure(raw, { units: { Scheibe: 60 } }, table[0]), { grams: 120, count: 2, unit: 'Scheibe' });
  assert.deepEqual(measure(raw, { units: { Glas: 1 } }, table[0]), { grams: 90, count: 2, unit: 'Scheibe' });
  assert.deepEqual(measure(raw, null, table[2]), { grams: 70, count: 2, unit: 'Scheibe' });
  assert.deepEqual(measure({ grams: 70, count: 70, unit: 'g' }, { units: { Scheibe: 60 } }, table[0]), { grams: 70 });
  for (const nonsense of [{ count: 0 }, { count: -1 }, { count: 101 }, { count: NaN }, { unit: 'Eimer' }, { count: 100, unit: 'Teller' }]) {
    assert.deepEqual(measure({ ...raw, ...nonsense }, null, { units: { Scheibe: 45, Teller: 400 } }), { grams: 70 },
      JSON.stringify(nonsense));
  }
  assert.equal(measure({ grams: 30, count: 0.75, unit: 'Scheibe' }, null, table[0]).grams, 33.8);
  assert.equal(UNITS.at(-1), 'Portion');
});

test('a stand-in far from the estimate is not believed', () => {
  // A bowl of milk that only has a portion: 50 g were meant, not 250.
  const milk = { units: { Portion: 250, Glas: 250 } };
  assert.deepEqual(measure({ grams: 50, count: 1, unit: 'Schüssel' }, null, milk), { grams: 50 });
  assert.deepEqual(measure({ grams: 700, count: 1, unit: 'Schüssel' }, null, milk), { grams: 700 });
  // Up to 2.5 times either way it stands.
  for (const grams of [100, 250, 625]) {
    assert.deepEqual(measure({ grams, count: 1, unit: 'Schüssel' }, null, milk), { grams: 250, count: 1, unit: 'Schüssel' }, `${grams}`);
  }
  // A weight for exactly this unit corrects the estimate, however far off: of the table or the own food.
  assert.deepEqual(measure({ grams: 50, count: 1, unit: 'Glas' }, null, milk), { grams: 250, count: 1, unit: 'Glas' });
  assert.deepEqual(measure({ grams: 50, count: 1, unit: 'Schüssel' }, { units: { Schüssel: 300 } }, milk),
    { grams: 300, count: 1, unit: 'Schüssel' });
  // Without an estimate there is nothing to hold against it.
  assert.deepEqual(measure({ grams: 0, count: 1, unit: 'Schüssel' }, null, milk), { grams: 250, count: 1, unit: 'Schüssel' });
});

test('amounts are said with their plural', () => {
  const texts = [[2, 'Scheibe'], [1, 'Scheibe'], [2, 'Glas'], [3, 'Dose'], [2, 'Stück'], [2, 'EL'], [0.75, 'Portion'],
    [1.5, 'Tasse'], [1.3, 'Stück'], [2, 'Blatt'], [0.5, 'Schüssel']].map(([count, unit]) => amountText({ count, unit }));
  assert.deepEqual(texts, ['2 Scheiben', '1 Scheibe', '2 Gläser', '3 Dosen', '2 Stück', '2 EL', '¾ Portion', '1½ Tassen',
    '1,3 Stück', '2 Blätter', '½ Schüssel']);
  assert.equal(amountText({ grams: 5 }), '');
});

test('the values: own food, own correction, table, AI', () => {
  const mine = [{ id: 'f1', name: 'Mischbrot', kcal100: 300, units: { Scheibe: 60 } }, { id: 'f2', name: 'Ei', units: { Stück: 70 } }];
  const corrected = { name: 'Mischbrot', grams: 10, kcal100: 111, protein100: 1, carbs100: null, fat100: null, from: 'hand' };
  const meals = [{ at: '2027-01-05T08:00:00Z', items: [corrected] }];
  const sources = sourcesOf({ foods, meals, profile: { foods: mine } });
  const raw = (name, extra) => ({ name, grams: 10, count: 2, unit: 'Scheibe', kcal100: 200, protein100: 10, ...extra });
  assert.deepEqual(resolveItem(raw('Mischbrot'), sources),
    { name: 'Mischbrot', grams: 120, count: 2, unit: 'Scheibe', kcal100: 300, protein100: null, carbs100: null, fat100: null, from: 'mine' });
  const egg = resolveItem(raw('Ei', { unit: 'Stück' }), sources);
  assert.deepEqual([egg.from, egg.grams, egg.kcal100], ['table', 140, 200]);
  assert.equal(resolveItem(raw('Mischbrot'), sourcesOf({ foods, meals, profile: { foods: [] } })).from, 'hand');
  // A change by hand keeps the unit.
  const meal = { items: [egg], state: 'estimated' };
  assert.deepEqual([setItem(meal, 0, { grams: 100 }).items[0].unit, setItem(meal, 0, { grams: 100 }).items[0].count], ['Stück', 2]);
});

test('grams that change other than by hand lose their unit', () => {
  const bread = { name: 'Mischbrot', grams: 90, count: 2, unit: 'Scheibe', kcal100: 250, protein100: 8 };
  assert.deepEqual(scaleItems([bread], 1)[0], bread);
  assert.ok(!('unit' in scaleItems([bread], 3)[0]));
  const fitted = adaptPortion([bread], { target: 100, direction: 'lose', foods: { group: () => 'side' } });
  assert.ok(fitted.changed && !('unit' in fitted.items[0]) && !('count' in fitted.items[0]));
});

test('learning a weight, and taking it back', () => {
  const item = { name: 'Mischbrot', grams: 90, count: 2, unit: 'Scheibe' };
  const learned = learnWeight([], item, 120);
  assert.equal(learned.each, 60);
  assert.equal(learned.before, undefined);
  assert.deepEqual(learned.list.map(({ name, units }) => ({ name, units })), [{ name: 'Mischbrot', units: { Scheibe: 60 } }]);
  assert.deepEqual(unlearnWeight(learned.list, item, learned), [], 'made only for this');
  assert.equal(learnWeight([], item, 94), null, 'less than 5 %');
  assert.ok(learnWeight([], item, 94.5));
  assert.equal(learnWeight(learned.list, { ...item, grams: 90 }, 120), null, 'known already');
  assert.equal(learnWeight([], { name: 'x', grams: 90 }, 120), null, 'no unit');

  const own = [{ id: 'f1', name: 'mischbrot', kcal100: 200, units: { Scheibe: 50, Portion: 80 } }];
  const again = learnWeight(own, item, 130);
  assert.deepEqual(again.list, [{ id: 'f1', name: 'mischbrot', kcal100: 200, units: { Scheibe: 65, Portion: 80 } }]);
  assert.deepEqual(unlearnWeight(again.list, item, again), own);
  const changed = putFood(again.list, { ...again.list[0], units: { Scheibe: 70 } });
  assert.equal(unlearnWeight(changed, item, again), changed, 'changed again meanwhile');
});

test('remembering a food: values replace, weights are added', () => {
  const first = rememberFood([], { name: 'Testriegel', kcal100: 400, protein100: null, carbs100: 20, units: { Stück: 45 } });
  assert.deepEqual(first.map(({ id, ...rest }) => rest), [{ name: 'Testriegel', kcal100: 400, carbs100: 20, units: { Stück: 45 } }]);
  const second = rememberFood(first, { name: 'testriegel', kcal100: 380, units: { Packung: 180 } });
  assert.deepEqual(second, [{ id: first[0].id, name: 'Testriegel', kcal100: 380, units: { Stück: 45, Packung: 180 } }]);
  assert.deepEqual(rememberFood(second, { name: 'Testriegel', units: { Stück: 50 } })[0],
    { id: first[0].id, name: 'Testriegel', kcal100: 380, units: { Stück: 50, Packung: 180 } });
  assert.deepEqual(removeFood(second, first[0].id), []);
});

test('the check weighs with the same function and does not flag another guess of a unit', () => {
  const own = (mine) => (raw) => resolveItem(raw, sourcesOf({ foods, meals: [], profile: { foods: mine } }));
  const meal = (item) => ({ id: 'm1', at: '2027-01-05T08:00:00Z', name: 'A', input: 'a', portion: 1, state: 'estimated', byHand: false, items: [item] });
  const check = (item, raw, mine = []) => {
    const sent = meal(item);
    return applyChecks([sent], snapshot([sent]), [{ ref: 1, items: [raw], reason: 'mehr' }], own(mine));
  };
  const raw = (name, extra) => ({ name, grams: 500, count: 2, unit: 'Scheibe', kcal100: 200, protein100: 10, carbs100: 20, fat100: 5, ...extra });
  const bread = own([])(raw('Mischbrot', { grams: 80 }));
  assert.equal(bread.grams, 90);
  assert.equal(check(bread, raw('Mischbrot')).silent, 1, 'the weight of the table');
  const heavy = own([{ id: 'f', name: 'Mischbrot', units: { Scheibe: 60 } }])(raw('Mischbrot'));
  assert.equal(check(heavy, raw('Mischbrot'), [{ id: 'f', name: 'Mischbrot', units: { Scheibe: 60 } }]).updates[0].items[0].grams, 120);
  const unknown = own([])(raw('Testpulver', { grams: 80 }));
  const kept = check(unknown, raw('Testpulver'));
  assert.equal(kept.silent, 1);
  assert.equal(kept.updates[0].items[0].grams, 80);
  const more = check(unknown, raw('Testpulver', { count: 3 }));
  assert.equal(more.updates[0].items[0].grams, 500, 'another amount is another estimate');
});

test('a unit that is missing is stood in for by a related one', () => {
  // Without an estimate, so that only the weights are looked at.
  const grams = (units, unit) => measure({ grams: 0, count: 1, unit }, null, { units }).grams;
  const cases = [
    [{ Scheibe: 25 }, 'Stück', 25], [{ Riegel: 20 }, 'Stück', 20], [{ Scheibe: 25, Kugel: 60 }, 'Stück', 0],
    [{ Portion: 100 }, 'Stück', 100], [{ Portion: 99 }, 'Stück', 0], [{ Zehe: 4, Portion: 150 }, 'Stück', 0],
    [{ Teller: 450, Portion: 400 }, 'Schüssel', 450], [{ Schüssel: 300 }, 'Teller', 300], [{ Portion: 400 }, 'Teller', 400],
    [{ Glas: 300 }, 'Becher', 250], [{ Glas: 300 }, 'Tasse', 200], [{ Becher: 150 }, 'Glas', 250], [{ Portion: 200 }, 'Glas', 0],
    [{ Stück: 50 }, 'Portion', 0], [{ Stück: 50 }, 'Scheibe', 0],
  ];
  for (const [units, unit, expected] of cases) assert.equal(grams(units, unit), expected, `${unit} of ${JSON.stringify(units)}`);
  // An own weight counts for the fallback too.
  assert.equal(measure({ grams: 0, count: 2, unit: 'Stück' }, { units: { Scheibe: 30 } }, {}).grams, 60);
  assert.deepEqual(said('eine Testpaella'), ['1 Portion Testpaella 400']);
  assert.deepEqual(said('2 Testwurstteller'), ['2 Portion Testwurstteller 700']);
  assert.deepEqual(said('1 Schüssel Testpaella'), ['1 Schüssel Testpaella 450']);
  assert.deepEqual(said('1 Stück Testriegelchen'), ['1 Stück Testriegelchen 20']);
  assert.deepEqual(said('1 Tasse Testsaft'), ['1 Tasse Testsaft 200']);
  assert.deepEqual(said('2 Testgarbe'), ['2 Zehe Testgarbe 8'], 'the pieces it has');
});

test('one name for several foods: the first of the table where they are alike, else nothing is certain', () => {
  const variant = (name, alias, kcal100, protein100) => food(name, { Stück: 50 }, { aliases: [alias], kcal100, protein100 });
  const several = createFoods([
    variant('Testkloß, roh', 'Testkloß', 200, 10), variant('Testkloß, gekocht', 'Testkloß', 230, 13),
    variant('Testmus hell', 'Testmus', 100, 5), variant('Testmus dunkel', 'Testmus', 116, 5),
    variant('Testtaler klein', 'Testtaler', 100, 5), variant('Testtaler fein', 'Testtaler', 100, 8.5),
  ]);
  const found = (text) => parseSimple(text, { foods: several })?.map(({ name, grams }) => `${name} ${grams}`) ?? null;
  // Exactly 15 % and 3 g apart are still alike.
  assert.deepEqual(found('2 Testkloß'), ['Testkloß, roh 100']);
  assert.deepEqual(found('ein Testkloß'), ['Testkloß, roh 50']);
  assert.deepEqual(found('1 Testkloß, gekocht'), ['Testkloß, gekocht 50']);
  assert.equal(found('1 Testmus'), null, 'kcal too far apart');
  assert.equal(found('1 Testtaler'), null, 'protein too far apart');
  assert.equal(several.find('Testkloß'), null, 'what the AI names is not chosen without its calories');
  // A state that is only similar stays uncertain.
  assert.equal(found('1 Testmus hell, gebraten'), null);
});

test('a spray of oil: said in many ways, weighed finely, a weight of its own, nothing stands in', () => {
  const oil = createFoods([food('Testöl', { EL: 10, TL: 4, Sprühstoß: 0.5, Portion: 10 }, { aliases: ['Öl'] }),
    food('Testbutter', { Portion: 10 })]);
  const sprayed = (text, mine = []) => parseSimple(text, { foods: oil, mine: byName(mine) })
    ?.map(({ name, grams, count, unit }) => `${count} ${unit} ${name} ${grams}`) ?? null;
  for (const text of ['2 Sprühstöße Öl', '2 Sprühstösse Öl', '2 Sprüher Öl', 'zwei Sprüher Testöl', 'Öl 2 Sprühstöße',
    '2 Sprühstößen Öl']) assert.deepEqual(sprayed(text), ['2 Sprühstoß Testöl 1'], text);
  assert.deepEqual(sprayed('1 Sprühstoß Öl'), ['1 Sprühstoß Testöl 0.5']);
  assert.deepEqual(sprayed('ein Sprühstoss Testöl'), ['1 Sprühstoß Testöl 0.5']);
  assert.equal(sprayed('2 Spritzer Öl'), null);
  assert.equal(sprayed('2 Sprüher Testbutter'), null);
  assert.equal(sprayed('2 Testöl'), null, 'a spray is not what a bare number means');

  const own = [{ id: 'f1', name: 'Olivenöl', aliases: ['Öl'], units: { Sprühstoß: 0.3 } }];
  const both = createFoods([food('Olivenöl', { Sprühstoß: 0.5, Portion: 10 }, { kcal100: 899 })]);
  const items = parseSimple('2 Sprüher Öl', { foods: both, mine: byName(own) })
    .map((part) => resolveItem(part, sourcesOf({ foods: both, meals: [], profile: { foods: own } })));
  assert.deepEqual(items.map(({ name, grams, count, unit, kcal100 }) => [name, grams, count, unit, kcal100]),
    [['Olivenöl', 0.6, 2, 'Sprühstoß', 899]]);

  assert.deepEqual(['Stück', 'TL', 'Portion', 'EL'].map((unit) => weightOf({ Sprühstoß: 0.5 }, unit)),
    [undefined, undefined, undefined, undefined]);
  assert.equal(weightOf({ TL: 4, Portion: 10 }, 'Sprühstoß'), undefined);
  assert.deepEqual([amountText({ count: 1, unit: 'Sprühstoß' }), amountText({ count: 2, unit: 'Sprühstoß' })],
    ['1 Sprühstoß', '2 Sprühstöße']);
});

test('a spray of oil: a light weight is learned', () => {
  const item = { name: 'Testöl', grams: 1, count: 2, unit: 'Sprühstoß' };
  assert.equal(learnWeight([], item, 0.6).each, 0.3);
  assert.equal(learnWeight([], item, 0.08), null);
  assert.equal(learnWeight([], { ...item, unit: 'TL' }, 0.6), null);
});

test('simple entries: a leading unit is the unit, also where the table has a name like „Tomaten, Dose“', () => {
  const tins = createFoods([
    food('Testfrucht', { Stück: 100, Portion: 100 }),
    food('Testfrucht, Dose', { Dose: 400, Portion: 200 }, { aliases: ['Dosentestfrucht', 'gehackte Testfrucht'] }),
    food('Testfisch im Saft', { Dose: 150, Portion: 100 }, { aliases: ['Testfisch', 'Testfisch, Dose'] }),
    food('Testkohl, Glas', { Portion: 150 }, { aliases: ['Testkohl'] }),
  ]);
  const got = (text) => parseSimple(text, { foods: tins })?.map(({ name, grams, count, unit }) => `${count} ${unit} ${name} ${grams}`);
  const cases = {
    '1 Dose Testfrucht': ['1 Dose Testfrucht, Dose 400'],
    'eine Dose gehackte Testfrucht': ['1 Dose Testfrucht, Dose 400'],
    'Dose Testfrucht': ['1 Dose Testfrucht, Dose 400'],
    '1 große Dose Testfrucht': ['1.3 Dose Testfrucht, Dose 520'],
    '2 Dosen Testfisch': ['2 Dose Testfisch im Saft 300'],
    'Testfisch 1 Dose': ['1 Dose Testfisch im Saft 150'],
    // Without a weight for the unit the name stands, as before.
    '1 Glas Testkohl': ['1 Portion Testkohl, Glas 150'],
    // The unit behind the name is part of the name.
    'Testfrucht, Dose': ['1 Portion Testfrucht, Dose 200'],
  };
  for (const [text, parts] of Object.entries(cases)) assert.deepEqual(got(text), parts, text);
});
