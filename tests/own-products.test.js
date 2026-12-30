// Own products named in a text, their other names, frequent unknown ingredients, the log of corrections and the text of
// „Tabelle verbessern“. All foods are invented.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanProfile } from '../backup.js';
import { applyChecks, snapshot } from '../check.js';
import { repeat } from '../days.js';
import { createFoods } from '../foods.js';
import { byName, findMine, namedIn, ownNames, rememberFood } from '../mine.js';
import { resolveItem } from '../nutrition.js';
import {
  forgetChange, forgetCheck, frequentProduct, MAX_LOG, noteChange, noteCheck, reportText, tableReport,
} from '../tablereport.js';
import { checkTask, mealTask } from '../tasks.js';

const own = (name, aliases = [], fields = { kcal100: 400 }) => ({ id: name, name, ...fields, ...(aliases.length && { aliases }) });
const MINE = [
  own('Testskyr Himbeere', ['Beerenbecher']),
  own('Testskyr'),
  own('Zauberriegel Nuss', ['Zauberriegel']),
  own('Geheimnudeln', ['Versteckname']),
  own('Testbrot', [], { units: { Scheibe: 60 } }),
];
const food = (name, kcal100, aliases = [], units = {}) => ({ name, aliases, group: 'side', kcal100, protein100: 8, carbs100: 40, fat100: 3, units });
const FOODS = createFoods([food('Testreis, roh', 350, ['Testreis']), food('Testreis, gekocht', 130, ['Testreis']),
  food('Bällchen', 250), food('Testmilch', 60)]);
const item = (name, grams = 100, more = {}) => ({ name, grams, kcal100: 250, protein100: 8, carbs100: 40, fat100: 3, from: 'ai', ...more });
const meal = (id, items, more = {}) => ({
  id, at: `2027-03-0${id.slice(-1)}T12:00:00+01:00`, source: 'text', input: 'GEHEIMTEXT', name: 'GEHEIMNAME', portion: 1,
  items, assumption: '', state: 'estimated', byHand: false, favorite: false, photo: null, ...more,
});

test('names win over other names, and other names are found like names', () => {
  const list = [own('Alpha', ['Beta']), own('Beta')];
  assert.equal(byName(list).get('beta').name, 'Beta');
  assert.equal(findMine(MINE, 'beerenbecher').name, 'Testskyr Himbeere');
  assert.equal(rememberFood(MINE, { name: 'Zauberriegel', units: { Riegel: 40 } }).find((f) => f.id === 'Zauberriegel Nuss').units.Riegel, 40);
});

test('which own foods a text names: whole words next to each other, the longest first, none over another', () => {
  const said = (text) => namedIn(MINE, text).map((hit) => [hit.food.name, hit.said]);
  assert.deepEqual(said('ein Testskyr-Himbeere und ein TESTSKYR'),
    [['Testskyr Himbeere', 'Testskyr-Himbeere'], ['Testskyr', 'TESTSKYR']]);
  assert.deepEqual(said('der Beerenbecher'), [['Testskyr Himbeere', 'Beerenbecher']]);
  assert.deepEqual(said('Testskyrsauce, Himbeere Zauber Riegel'), []);
  // A weight alone makes no product.
  assert.deepEqual(said('2 Scheiben Testbrot'), []);
});

test('an ingredient of the answer takes the name of the own food that the text names', () => {
  const map = ownNames(MINE, 'Testskyr Himbeere und Zauberriegel');
  assert.equal(map(item('Testskyr Himbeere Vanille')).name, 'Testskyr Himbeere');
  assert.equal(map(item('Zauberriegel, Haselnuss')).name, 'Zauberriegel Nuss');
  assert.equal(map(item('zauberriegel')).said, 'zauberriegel');
  assert.equal(map(item('Testskyrdrink')).name, 'Testskyrdrink');
  const photo = ownNames(MINE, '');
  assert.equal(photo(item('Testskyr Himbeere Vanille')).name, 'Testskyr Himbeere Vanille');
  assert.equal(photo(item('Beerenbecher')).name, 'Testskyr Himbeere');
  const resolved = resolveItem(map(item('Testskyr Himbeere Vanille')), { foods: FOODS, own: new Map(), mine: byName(MINE) });
  assert.deepEqual([resolved.name, resolved.kcal100, resolved.from, 'said' in resolved], ['Testskyr Himbeere', 400, 'mine', false]);
});

test('only names that stand in the text go to Google, for a meal and for the check', () => {
  const text = 'ein Beerenbecher';
  const products = namedIn(MINE, text).map((hit) => hit.said);
  const { prompt } = mealTask({ text, products: [...products, 'Geheimnudeln'] });
  assert.match(prompt, /Diese Namen aus der Angabe sind feste Produkte\. Nimm jeden als eine Zutat mit genau diesem Namen: „Beerenbecher“\./);
  assert.doesNotMatch(prompt, /Testskyr|Zauber|Geheim|Versteck|400/);
  assert.doesNotMatch(mealTask({ text: 'ein Apfel', products: namedIn(MINE, 'ein Apfel').map((hit) => hit.said) }).prompt, /feste Produkte/);
  const check = checkTask([
    { ref: 1, name: 'A', input: text, items: [], products: [...products, 'Geheimnudeln'] },
    { ref: 2, name: 'B', input: 'Suppe', items: [], products: [] },
  ]).prompt;
  assert.match(check, /ref 1: A\n[^]*Feste Produkte: „Beerenbecher“\n\nref 2/);
  assert.match(check, /Was bei einem ref unter „Feste Produkte“ steht/);
  assert.doesNotMatch(check, /Testskyr|Geheim|Zauber/);
  assert.doesNotMatch(checkTask([{ ref: 1, name: 'A', input: 'Suppe', items: [] }]).prompt, /Feste Produkte/);
});

test('a check that answers with a longer name of a product keeps it the same ingredient', () => {
  const meals = [meal('m1', [item('Testskyr Himbeere', 100, { from: 'mine', kcal100: 400 })], { input: 'Testskyr Himbeere' })];
  const map = ownNames(MINE, meals[0].input);
  const answer = [{ ref: 1, name: 'Neu', items: [map(item('Testskyr Himbeere mild', 100))], reason: '' }];
  const { updates } = applyChecks(meals, snapshot(meals), answer, (raw) => resolveItem(raw, { foods: FOODS, own: new Map(), mine: byName(MINE) }));
  assert.deepEqual([updates[0].items[0].name, updates[0].items[0].kcal100, updates[0].review], ['Testskyr Himbeere', 400, undefined]);
});

test('the table knows whole names, also ambiguous ones, not part by part', () => {
  assert.ok(FOODS.has('Testreis'));
  assert.ok(FOODS.has('Testreis, gekocht'));
  assert.ok(!FOODS.has('Testriegel Bällchen'));
});

test('a product is offered from the third meal on, not for copies, pots, what is known, put off or being asked', () => {
  const options = { foods: FOODS, mine: MINE };
  const three = (name, more) => ['m1', 'm2', 'm3'].map((id) => meal(id, [item(name)], more));
  assert.equal(frequentProduct(three('Wunderkeks'), options), 'Wunderkeks');
  assert.equal(frequentProduct(three('Wunderkeks').slice(1), options), null);
  assert.equal(frequentProduct([meal('m1', [item('Wunderkeks'), item('Wunderkeks')])], options), null);
  for (const name of ['Testmilch', 'Testreis', 'Beerenbecher']) assert.equal(frequentProduct(three(name), options), null);
  for (const source of ['prepared', 'shared']) assert.equal(frequentProduct(three('Wunderkeks', { source }), options), null);
  const copies = three('Wunderkeks').slice(0, 1);
  copies.push(repeat(copies[0], new Date()), repeat(copies[0], new Date()));
  assert.equal(frequentProduct(copies, options), null);
  assert.equal(frequentProduct(three('Wunderkeks'), { ...options, dismissed: ['wunderkeks'] }), null);
  assert.equal(frequentProduct(three('Wunderkeks'), { ...options, pending: ['m2'] }), null);
  assert.equal(frequentProduct([...three('Wunderkeks'), meal('m4', [], { state: 'waiting', input: 'ein Wunderkeks' })], options), null);
});

test('one entry per ingredient and meal, none for what was changed back or typed by hand', () => {
  const before = item('Testbrot', 90, { count: 2, unit: 'Scheibe' });
  let log = noteChange([], 'm1', before, { ...before, grams: 100 });
  log = noteChange(log, 'm1', { ...before, grams: 100 }, { ...before, grams: 120 });
  assert.deepEqual(log, [{ kind: 'hand', ref: 'm1', name: 'Testbrot', count: 2, unit: 'Scheibe',
    before: { grams: 90, kcal100: 250, protein100: 8 }, after: { grams: 120, kcal100: 250, protein100: 8 } }]);
  assert.deepEqual(noteChange(log, 'm1', { ...before, grams: 120 }, before), []);
  assert.deepEqual(forgetChange(log, 'm1', 'testbrot'), []);
  assert.equal(noteChange([], 'm1', { ...before, from: 'hand' }, { ...before, grams: 1 }).length, 0);
  for (let i = 0; i < MAX_LOG + 5; i += 1) log = noteChange(log, `n${i}`, before, { ...before, grams: 1 });
  assert.equal(log.length, MAX_LOG);
});

test('a visible check notes what changed, and „Rückgängig“ takes it back', () => {
  const changed = meal('m1', [item('Nudeln', 140), item('Öl', 10, { kcal100: 884 }), item('Soße', 101)], {
    review: { before: { items: [item('Nudeln', 100), item('Soße', 100), item('Butter', 10)] }, reason: 'x' },
  });
  const log = noteCheck([], changed);
  assert.deepEqual(log.map((entry) => [entry.name, entry.before?.grams ?? null, entry.after?.grams ?? null]),
    [['Nudeln', 100, 140], ['Butter', 10, null], ['Öl', null, 10]]);
  assert.deepEqual(forgetCheck(log, 'm1'), []);
});

test('the text says what the table lacks and what was changed, and nothing private', () => {
  const meals = ['m1', 'm2', 'm3'].map((id, i) => meal(id, [
    item('Wunderkeks', 40 + i * 10, { count: 1, unit: 'Riegel', kcal100: 410 }),
    item('Bällchen, gebraten', 120, { from: 'table', kcal100: 250 }),
    item('Testskyr', 100, { from: 'mine' }),
  ]));
  let log = noteChange([], 'm1', item('Testmilch', 200, { from: 'table' }), item('Testmilch', 300));
  log = noteCheck(log, meal('m2', [item('Öl', 10, { kcal100: 884 })], { review: { before: { items: [] }, reason: '' } }));
  const groups = tableReport({ meals, corrections: log, foods: FOODS, mine: MINE });
  const text = reportText(groups);
  assert.equal(text, [
    'Food: Tabelle verbessern',
    'Fehlt in der Tabelle\n- Bällchen, gebraten: 3×, 120 g je Portion, gerechnet als „Bällchen“ (250 kcal/100 g)\n- Wunderkeks: 3×, 50 g je Riegel, KI: 410 kcal/100 g',
    'Von dir berichtigt\n- Testmilch: 200 g → 300 g',
    'Von der Nachprüfung geändert\n- Öl: neu, 10 g, 884 kcal/100 g',
  ].join('\n\n'));
  assert.doesNotMatch(text, /GEHEIM|2027|12:00|Testskyr|m1/);
  assert.doesNotMatch(reportText(groups, new Set([groups[0].lines[0].key, groups[1].lines[0].key])), /Bällchen|berichtigt/);
  assert.equal(reportText(tableReport({ meals: [], corrections: [], foods: FOODS, mine: [] })), '');
});

test('other names and „nicht mehr fragen“ stay in the profile, and old profiles stay as they were', () => {
  const profile = cleanProfile({ foods: [own('Alpha', ['Beta', '  '])], noPack: ['wunderkeks', ''] });
  assert.deepEqual([profile.foods[0].aliases, profile.noPack], [['Beta', '  '], ['wunderkeks']]);
  assert.ok(!('noPack' in cleanProfile({})));
});
