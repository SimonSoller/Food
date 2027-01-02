import assert from 'node:assert/strict';
import { test } from 'node:test';
import { amountOf, nextShopping, shoppingDays, shoppingGroups, shoppingRows, shoppingText, weekToShop } from '../shopping.js';
import { readWeek } from '../week.js';
import { sampleWeek } from './week-sample.js';

const week = (change, extra = {}) => {
  const { data, errors } = readWeek(JSON.stringify(sampleWeek(change)));
  assert.equal(errors, undefined);
  return { plan: data, me: 'a', ticked: {}, own: [], skipped: {}, ...extra };
};
const FIRST = '2027-01-30';
const SECOND = '2027-02-03';
const line = (rows, name) => rows.find((row) => row.name === name);
const summary = (rows) => Object.fromEntries(rows.map((row) => [row.name, row.amount]));

test('pieces are rounded up, weights to ten, a pinch is „etwas“', () => {
  assert.equal(amountOf(1101, { each: 80 }), '14 Stück (1,1 kg)');
  assert.equal(amountOf(160, { each: 80 }), '2 Stück (160 g)');
  assert.equal(amountOf(161, { each: 80 }), '3 Stück (240 g)');
  assert.equal(amountOf(1, { each: 80 }), '1 Stück (80 g)');
  assert.equal(amountOf(146), '150 g');
  assert.equal(amountOf(150.0000001), '150 g');
  assert.equal(amountOf(1200), '1,2 kg');
  assert.equal(amountOf(1116), '1,12 kg');
  assert.equal(amountOf(996), '1,0 kg');
  assert.equal(amountOf(1000, { unit: 'ml' }), '1,0 l');
  assert.equal(amountOf(340, { unit: 'ml' }), '340 ml');
  assert.equal(amountOf(4), 'etwas');
  assert.equal(amountOf(5), '10 g');
});

test('each ingredient is bought on the last shopping day on or before its cooking day, over both people', () => {
  const w = week();
  assert.deepEqual(shoppingDays(w.plan), [FIRST, SECOND]);
  const first = summary(shoppingRows(w, FIRST));
  // Breakfast and dinner of Monday for both: 2 × (50 + 80), the soup of Sunday is cooked once for all three days.
  assert.equal(first.Testkartoffeln, '23 Stück (1,8 kg)');
  assert.equal(first.Testmilch, '1,0 l');
  assert.equal(first.Testflocken, '260 g');
  assert.equal(first.Testschinken, '120 g');
  assert.equal(first.Testgewürz, '10 g');
  assert.equal(first.Testnuss, '30 g');
  assert.equal(first['Obst für zwischendurch'], '1 kg');
  const second = summary(shoppingRows(w, SECOND));
  assert.deepEqual(second, { Testflocken: '130 g', Testmilch: '500 ml' });
});

test('breakfast and lunch of a shopping day are bought before it, dinner and cooking ahead that day', () => {
  const on = (meals) => week((x) => {
    x.days = meals.map(([day, slot, cook]) => ({ day, meals: [{ slot, dish: 'brei', ...(cook && { cook }) }] }));
    x.extras = [];
  });
  const where = (...meal) => [FIRST, SECOND].filter((day) => line(shoppingRows(on([meal]), day), 'Testflocken'));
  assert.deepEqual(where(SECOND, 'breakfast'), [FIRST]);
  assert.deepEqual(where(SECOND, 'lunch'), [FIRST]);
  assert.deepEqual(where(SECOND, 'dinner'), [SECOND]);
  assert.deepEqual(where(SECOND, 'snack'), [SECOND]);
  // Cooked ahead on the shopping day, for a day after.
  assert.deepEqual(where('2027-02-04', 'lunch', SECOND), [SECOND]);
  // Nothing before the first shopping day: the first.
  const early = week((x) => {
    x.days = [{ day: '2027-02-01', meals: [{ slot: 'breakfast', dish: 'brei' }] }];
    x.shopping = ['2027-02-01', SECOND];
    x.extras = [];
  });
  assert.ok(line(shoppingRows(early, '2027-02-01'), 'Testflocken'));
  assert.equal(line(shoppingRows(early, SECOND), 'Testflocken'), undefined);
});

test('what keeps is bought all at the first day; without shopping days on the first day of the week', () => {
  const keeps = week((x) => { x.goods[2].first = true; });
  assert.equal(line(shoppingRows(keeps, FIRST), 'Testflocken').amount, '390 g');
  assert.equal(line(shoppingRows(keeps, SECOND), 'Testflocken'), undefined);
  const none = week((x) => { x.shopping = []; x.extras[0].day = '2027-02-02'; });
  assert.deepEqual(shoppingDays(none.plan), ['2027-02-01']);
  assert.ok(line(shoppingRows(none, '2027-02-01'), 'Obst für zwischendurch'));
});

test('factor, goods without items and items without a good', () => {
  const w = week((x) => { x.goods[2] = { name: 'Flockenpackung', shelf: 'dry', items: ['testflocken'], factor: 0.5 }; });
  assert.equal(line(shoppingRows(w, SECOND), 'Flockenpackung').amount, '70 g');
  assert.equal(line(shoppingRows(w, FIRST), 'Testschinken').shelf, 'other');
});

test('what is usually there or in the pantry is asked about last', () => {
  const w = week();
  const groups = shoppingGroups(shoppingRows(w, FIRST, ['Testgewürz']));
  assert.deepEqual(groups.map((g) => g.title), ['Obst und Gemüse', 'Kühlregal', 'Sonstiges', 'Habt ihr das noch?']);
  assert.deepEqual(groups.at(-1).rows.map((r) => r.name), ['Testflocken', 'Testgewürz']);
});

test('ticks hang on day and name; own things are done in themselves and stand on every day', () => {
  const own = [{ id: 'o1', name: 'Kaffee', done: true }];
  const rows = shoppingRows(week(undefined, { own }), FIRST);
  const milk = line(rows, 'Testmilch');
  assert.equal(milk.key, `${FIRST}|testmilch`);
  assert.equal(milk.done, false);
  const ticked = shoppingRows(week(undefined, { ticked: { [milk.key]: true }, own }), FIRST);
  assert.ok(line(ticked, 'Testmilch').done);
  assert.ok(line(ticked, 'Kaffee').done);
  assert.ok(line(shoppingRows(week(undefined, { own }), SECOND), 'Kaffee'));
});

test('the text holds what is open, by shelf', () => {
  const rows = shoppingRows(week(undefined, { ticked: { [`${SECOND}|testmilch`]: true }, own: [{ id: 'o', name: 'Kaffee', done: false }] }), SECOND);
  assert.equal(shoppingText(rows), 'Sonstiges\n- Kaffee\n\nHabt ihr das noch?\n- Testflocken: 130 g');
  assert.equal(shoppingText(rows.map((row) => ({ ...row, done: true }))), '');
});

test('the next shopping day from today on, else the last', () => {
  const { plan } = week();
  assert.equal(nextShopping(plan, '2027-01-28'), FIRST);
  assert.equal(nextShopping(plan, '2027-01-31'), SECOND);
  assert.equal(nextShopping(plan, '2027-02-09'), SECOND);
});

test('the list is of the week that is shopped for next, unless one was chosen', () => {
  const old = week();
  const next = week((x) => {
    x.start = '2027-02-08';
    x.days = [{ day: '2027-02-08', meals: [{ slot: 'lunch', dish: 'topf' }] }];
    x.shopping = ['2027-02-06'];
    x.extras = [];
  });
  const start = (today, chosen) => weekToShop([old, next], today, chosen).plan.start;
  assert.equal(start('2027-02-03'), '2027-02-01');
  assert.equal(start('2027-02-06'), '2027-02-08');
  assert.equal(start('2027-02-06', '2027-02-01'), '2027-02-01');
  // Nothing left to shop: as „Woche“.
  assert.equal(start('2027-02-07'), '2027-02-08');
  assert.equal(start('2027-03-01', '2027-01-01'), '2027-02-08');
  assert.equal(weekToShop([], '2027-02-07'), null);
});
