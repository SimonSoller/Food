import assert from 'node:assert/strict';
import { test } from 'node:test';
import { addDays } from '../days.js';
import {
  balance, comparison, daysFrom, daytimeShares, dayTotals, energyShares, firstDay, formulaOf, headline, rolling, valuesOf,
  weekdayMeans, weightChange, weightMap, windowOf,
} from '../stats.js';
import { cleanProfile } from '../backup.js';

process.env.TZ = 'Europe/Berlin';

// Invented values only.
const TODAY = '2027-04-10';
const NOW = new Date(`${TODAY}T18:00:00+02:00`);
const item = (extra) => ({ name: 'Testbrei', grams: 500, kcal100: 400, protein100: 20, carbs100: 30, fat100: 10, from: 'ai', ...extra });
const meal = (day, extra, time = '12:30') => ({
  id: `m-${day}-${time}`, at: `${day}T${time}:00`, name: 'Testbrei', portion: 1, items: [item()], state: 'estimated', ...extra,
});
const logged = (from, count, extra) => Array.from({ length: count }, (_, i) => meal(addDays(from, i), extra));
const map = (from, count, value = () => 1, step = 1) => new Map(Array.from({ length: count },
  (_, i) => [addDays(from, i * step), value(i)]));

test('days: only finished ones with values; waiting, empty and future meals count for nothing', () => {
  const totals = dayTotals([
    meal('2027-04-08'), meal('2027-04-08', {}, '19:00'), meal('2027-04-09', { state: 'waiting' }),
    meal('2027-04-07', { items: [] }), meal(TODAY), meal('2027-05-01'),
    meal('2027-04-06', { items: [item({ kcal100: null, protein100: null })] }),
  ], TODAY);
  assert.deepEqual([...totals.keys()], ['2027-04-08']);
  assert.deepEqual(totals.get('2027-04-08'), { kcal: 4000, protein: 200, carbs: 300, fat: 100 });
});

test('days are local ones, also around midnight and the change of the clocks', () => {
  const totals = dayTotals([
    meal('2027-03-27', { at: '2027-03-27T23:30:00+01:00' }), meal('2027-03-28', { at: '2027-03-28T00:30:00+01:00' }),
    meal('2027-03-28', { at: '2027-03-28T22:30:00Z' }),
  ], TODAY);
  assert.deepEqual([...totals.keys()], ['2027-03-27', '2027-03-28', '2027-03-29']);
  assert.equal(daysFrom('2027-03-27', '2027-03-30').length, 4);
  assert.equal(daysFrom('2027-10-30', '2027-11-02').length, 4);
});

test('carbohydrates and fat are unknown where too much of a day does not name them', () => {
  const bare = item({ carbs100: null, fat100: null });
  const little = item({ grams: 40, carbs100: null, fat100: null });
  const totals = dayTotals([meal('2027-04-07', { items: [item(), bare] }), meal('2027-04-08', { items: [item(), little] })], TODAY);
  assert.deepEqual([totals.get('2027-04-07').carbs, totals.get('2027-04-07').fat], [null, null]);
  assert.equal(totals.get('2027-04-08').carbs, 150);
  assert.deepEqual([...valuesOf(totals, 'fat').keys()], ['2027-04-08']);
});

test('the window: 30 calendar days, ten logged ones, or four weights 14 days apart', () => {
  const food = map('2027-03-01', 10);
  assert.equal(windowOf(food, '2027-03-10', 'food').length, 10);
  assert.equal(windowOf(food, '2027-03-09', 'food'), null);
  assert.equal(windowOf(food, '2027-03-30', 'food').length, 10);
  assert.equal(windowOf(food, '2027-03-31', 'food'), null, 'the first day has left the window');
  const at = (days) => new Map(days.map((d) => [d, 65]));
  assert.ok(windowOf(at(['2027-03-01', '2027-03-02', '2027-03-03', '2027-03-15']), '2027-03-15', 'weight'));
  assert.equal(windowOf(at(['2027-03-01', '2027-03-02', '2027-03-03', '2027-03-14']), '2027-03-14', 'weight'), null);
  assert.equal(windowOf(at(['2027-03-01', '2027-03-08', '2027-03-15']), '2027-03-15', 'weight'), null);
});

test('the rolling average takes in what lies before the first day shown, and leaves gaps', () => {
  const values = map('2027-01-01', 40, (i) => i);
  const days = daysFrom('2027-02-01', '2027-03-20');
  const found = rolling(values, days, 'food');
  assert.equal(found[0], (31 + 2) / 2);
  assert.equal(found.at(-1), null);
  assert.equal(found.length, days.length);
  assert.deepEqual(rolling(values, [], 'food'), []);
});

test('the number on top: the last 30 days, else everything since the start', () => {
  assert.equal(headline(new Map(), TODAY, 'food'), null);
  assert.deepEqual(headline(new Map([['2027-04-09', 2000]]), '2027-04-09', 'food'), { value: 2000, rolling: false });
  assert.deepEqual(headline(map('2027-03-01', 10, () => 1500), '2027-03-10', 'food'), { value: 1500, rolling: true });
  assert.equal(headline(map('2027-03-01', 3), '2027-02-01', 'food'), null);
});

test('future weights count for nothing', () => {
  assert.deepEqual([...weightMap([{ day: TODAY, kg: 65 }, { day: '2027-04-11', kg: 90 }], TODAY).keys()], [TODAY]);
});

test('the change per week is line against line: a steady loss comes out despite the lag', () => {
  const values = map('2027-01-01', 100, (i) => 70 - i * 0.05);
  const found = weightChange(values, daysFrom('2027-02-01', TODAY));
  assert.ok(Math.abs(found.perWeek + 0.35) < 1e-9, String(found.perWeek));
  // Also where the windows are only partly filled.
  const early = weightChange(values, daysFrom('2027-01-01', '2027-02-20'));
  assert.ok(Math.abs(early.perWeek + 0.35) < 1e-9, String(early.perWeek));
  assert.equal(weightChange(map('2027-04-01', 5, () => 65), daysFrom('2027-04-01', TODAY)), null);
  assert.equal(weightChange(new Map(), daysFrom('2027-04-01', TODAY)), null);
});

// Weights every four days over `span` days, the last yesterday.
const weighed = (span, count = 8, perDay = 0, wobble = 0) => Array.from({ length: count }, (_, i) => {
  const ago = 1 + Math.round(span * (count - 1 - i) / (count - 1));
  return { day: addDays(TODAY, -ago), kg: 65 + ago * perDay + (i % 2 ? wobble : -wobble) };
});

test('the range of the estimate: never under 150, wider over a short time or with scattered weights', () => {
  const found = (span, wobble = 0, count = 8) => balance({
    meals: logged(addDays(TODAY, -span - 1), span + 1), weights: weighed(span, count, 0, wobble),
  }, NOW);
  assert.equal(found(28).spread, 450);
  assert.equal(found(42).spread, 300);
  assert.equal(found(56).spread, 250);
  assert.equal(found(84).spread, 150);
  assert.ok(found(84, 1.5).spread > 300, 'scattered');
  assert.equal(found(28).estimate, 2000);
  assert.equal(found(28).usable, true);
  assert.equal(balance({ meals: logged(addDays(TODAY, -30), 30), weights: weighed(28, 8, -0.3) }, NOW).usable, false);
});

test('a year change and the last three months', () => {
  const now = new Date('2028-01-20T12:00:00');
  const weights = ['2027-10-01', '2027-12-01', '2027-12-12', '2027-12-25', '2028-01-10'].map((day) => ({ day, kg: 65 }));
  const found = balance({ meals: logged('2027-12-01', 50), weights }, now);
  assert.deepEqual([found.from, found.to, found.days, found.total], ['2027-12-01', '2028-01-10', 41, 41]);
});

test('nothing at all', () => {
  const found = balance({ meals: [], weights: [] }, NOW);
  assert.deepEqual(found.have, { weights: 0, span: 0, logged: 0, total: 0 });
  assert.equal(dayTotals([], TODAY).size, 0);
  assert.equal(firstDay(new Map(), new Map()), null);
  assert.equal(daytimeShares([], '2027-01-01', TODAY), null);
  assert.equal(energyShares(new Map(), '2027-01-01'), null);
  assert.deepEqual(weekdayMeans(new Map(), '2027-01-01'), [null, null, null, null, null, null, null]);
});

test('the formula beside the estimate, or why there is none', () => {
  const body = { sex: 'f', born: 1987, height: 170, weight: 65, work: 'mixed', sport: 'none' };
  const of = (extra) => formulaOf(cleanProfile({ body, ...extra }), NOW);
  assert.deepEqual(of({}), { value: 2250 });
  // A goal to lose weight or a number by hand does not change what the formula says for keeping it.
  assert.deepEqual(of({ goal: { kcal: 1500, direction: 'lose' } }), { value: 2250 });
  assert.deepEqual(of({ goal: { auto: false, kcal: 1500 } }), { why: 'off' });
  assert.deepEqual(of({ body: { ...body, born: 2015 } }), { why: 'age' });
  assert.deepEqual(of({ body: { ...body, sex: null } }), { why: 'missing' });
});

test('the sentence is right inside, above and below the range, and says when it gets better', () => {
  const found = { estimate: 2000, spread: 150 };
  assert.equal(comparison(found, { value: 2150 }), 'Die Formel liegt innerhalb der Spanne. Genauer geben es die Daten nicht her.');
  assert.match(comparison(found, { value: 2200 }), /200 kcal höher\. Das ist mehr als/);
  assert.match(comparison(found, { value: 1800 }), /200 kcal tiefer\. Das ist mehr als/);
  assert.match(comparison({ estimate: 2000, spread: 300 }, { value: 2000 }), /Mit mehr Wochen wird die Spanne enger\.$/);
  for (const why of ['off', 'age', 'missing']) assert.doesNotMatch(comparison(found, { why }), /undefined|höher|tiefer/);
});

test('weekdays, times of day and where the energy comes from', () => {
  const meals = [...logged('2027-03-29', 12), meal('2027-03-29', {}, '08:00'), meal('2027-03-29', {}, '19:00')];
  const totals = dayTotals(meals, TODAY);
  const means = weekdayMeans(totals, '2027-03-29');
  assert.equal(means[0], (6000 + 2000) / 2, 'Monday first');
  assert.equal(means[1], 2000);
  assert.deepEqual(daytimeShares(meals, '2027-03-29', TODAY).map((share) => Math.round(share * 14)), [1, 12, 1]);
  const energy = energyShares(totals, '2027-03-29');
  assert.equal(Math.round(energy.protein * 100), 28);
  assert.ok(Math.abs(energy.protein + energy.carbs + energy.fat - 1) < 1e-9);
  assert.equal(energyShares(totals, '2027-04-05'), null, 'too few days');
});

test('three years of meals and 2000 weights are computed quickly', () => {
  const meals = [];
  for (let i = 0; i < 1100; i += 1) {
    const day = addDays('2024-04-01', i);
    for (const time of ['08:00', '12:30', '16:00', '19:00']) meals.push(meal(day, {}, time));
  }
  const weights = Array.from({ length: 2000 }, (_, i) => ({ day: addDays(TODAY, -i), kg: 65 }));
  const started = performance.now();
  const totals = dayTotals(meals, TODAY);
  const byDay = weightMap(weights, TODAY);
  const days = daysFrom(addDays(TODAY, -365), addDays(TODAY, -1));
  rolling(byDay, days, 'weight');
  for (const name of ['kcal', 'protein']) rolling(valuesOf(totals, name), days, 'food');
  weightChange(byDay, days);
  balance({ meals, weights }, NOW, totals);
  daytimeShares(meals, days[0], TODAY);
  const took = performance.now() - started;
  // Generous: the suites run beside each other.
  assert.ok(took < 1000, `${took} ms`);
});
