// Days that look incomplete: the rules, the answers and everything that computes with whole days. All invented.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aiReport } from '../aireport.js';
import { cleanProfile, makeBackup, readBackup } from '../backup.js';
import { ANSWERS_KEPT, countedMeals, judgeDays, withAnswer } from '../complete.js';
import { addDays, dayKey, weekAverages } from '../days.js';
import { learnedShares } from '../portions.js';
import { balance, daytimeShares, dayTotals, energyShares } from '../stats.js';

process.env.TZ = 'Europe/Berlin';

const NOW = new Date('2027-03-01T12:00:00+01:00');
const TODAY = '2027-03-01';
// Keeping the weight takes 2,230 kcal: below 1,338 a day looks incomplete.
const BODY = { sex: 'f', born: 1987, height: 170, weight: 65, work: 'mixed', sport: 'none' };
const profile = (extra = {}) => cleanProfile({ body: BODY, ...extra });
const ago = (n) => addDays(TODAY, -n);

let ids = 0;
const meal = (day, kcal, time = '12:00', extra = {}) => ({
  id: `m${(ids += 1)}`, at: `${day}T${time}:00`, source: 'hand', name: 'Testbrei', portion: 1, state: 'estimated',
  items: [{ name: 'Testbrei', grams: 100, kcal100: kcal, protein100: kcal / 20, carbs100: kcal / 10, fat100: 5 }],
  assumption: '', byHand: false, favorite: false, photo: null, ...extra,
});
/** A day of `count` meals that add up to `kcal`. */
const day = (key, kcal = 2000, count = 2) => Array.from({ length: count }, (_, i) => meal(key, kcal / count, `${8 + i * 3}:00`.padStart(5, '0')));
/** Whole days on each of the `count` days up to `last` days ago. */
const history = (count, last = 2, kcal = 2000, entries = 2) => Array.from({ length: count }, (_, i) => day(ago(last + i), kcal, entries)).flat();
const yesterday = (meals, own = profile()) => judgeDays({ meals, profile: own }, NOW).get(ago(1));

test('too few calories: below 60 % of what keeping the weight takes', () => {
  assert.equal(yesterday(day(ago(1), 1300)).looks, true);
  assert.equal(yesterday(day(ago(1), 1350)).looks, false);
  // The adjustment after the entries counts in it.
  assert.equal(yesterday(day(ago(1), 1350), profile({ goalFit: { kcal: 250, day: ago(40) } })).looks, true);
  // Also with the calculation of the goal switched off.
  assert.equal(yesterday(day(ago(1), 1300), profile({ goal: { auto: false } })).looks, true);
});

test('without body data the middle of the last four weeks is the measure, from seven days on', () => {
  const none = cleanProfile({});
  const low = day(ago(1), 1000);
  assert.equal(yesterday([...history(6), ...low], none).looks, false);
  assert.equal(yesterday([...history(7), ...low], none).looks, true);
  assert.equal(yesterday([...history(7), ...day(ago(1), 1250)], none).looks, false);
  assert.equal(yesterday(low, none).looks, false);
  // What is older than four weeks says nothing.
  assert.equal(yesterday([...history(10, 30), ...low], none).looks, false);
});

test('one entry, or fewer than half of the usual number', () => {
  assert.equal(yesterday(day(ago(1), 2000, 1)).looks, true);
  assert.equal(yesterday(day(ago(1), 2000, 2)).looks, false);
  assert.equal(yesterday([...history(7, 2, 2000, 5), ...day(ago(1), 2000, 2)]).looks, true);
  assert.equal(yesterday([...history(7, 2, 2000, 4), ...day(ago(1), 2000, 2)]).looks, false);
  assert.equal(yesterday([...history(6, 2, 2000, 5), ...day(ago(1), 2000, 2)]).looks, false);
});

test('today, a day without values and a day with a waiting meal are not judged', () => {
  const waiting = meal(ago(1), 0, '18:00', { state: 'waiting', items: [] });
  assert.equal(yesterday([meal(ago(1), 300), waiting]).looks, false);
  assert.equal(yesterday([waiting]), undefined);
  assert.equal(judgeDays({ meals: [meal(TODAY, 100)], profile: profile() }, NOW).size, 0);
  assert.equal(countedMeals([meal(TODAY, 100)], profile(), NOW).length, 1);
});

test('the answer wins over the rules, both ways', () => {
  const low = day(ago(1), 500, 1);
  const full = day(ago(1));
  assert.deepEqual([yesterday(low).left, yesterday(low, profile({ days: { [ago(1)]: true } })).left], [true, false]);
  assert.deepEqual([yesterday(full).left, yesterday(full, profile({ days: { [ago(1)]: false } })).left], [false, true]);
  assert.equal(countedMeals(low, profile(), NOW).length, 0);
  assert.equal(countedMeals(low, profile({ days: { [ago(1)]: true } }), NOW).length, 1);
});

test('a day answered „no“ says nothing about what is usual; others left out do', () => {
  const none = profile({ body: {} });
  const meals = [...history(7, 2, 2000, 5), ...day(ago(1), 2000, 2)];
  const no = Object.fromEntries([2, 3, 4].map((n) => [ago(n), false]));
  assert.equal(yesterday(meals, none).looks, true);
  assert.equal(yesterday(meals, profile({ body: {}, days: no })).looks, false);
});

test('answers are set and taken back; the profile keeps none when there are none', () => {
  const one = withAnswer(profile(), ago(1), false);
  assert.deepEqual(one.days, { [ago(1)]: false });
  assert.equal('days' in withAnswer(one, ago(1)), false);
  const many = profile({ days: Object.fromEntries(Array.from({ length: ANSWERS_KEPT }, (_, i) => [ago(i + 2), true])) });
  const more = withAnswer(many, ago(1), true);
  assert.equal(Object.keys(more.days).length, ANSWERS_KEPT);
  assert.equal(more.days[ago(1)], true);
  assert.equal(more.days[ago(ANSWERS_KEPT + 1)], undefined);
});

test('a backup carries the answers; wrong ones are refused and never loaded; old backups have none', () => {
  const days = { [ago(1)]: false, [ago(2)]: true };
  const file = makeBackup({ meals: [], dishes: [], prepared: [], profile: profile({ days }) }, NOW);
  assert.deepEqual(readBackup(JSON.stringify(file)).data.profile.days, days);
  for (const wrong of [[true], 'x', { '2027-02-30': true }, { [ago(1)]: 'yes' }, JSON.parse('{"__proto__": true}')]) {
    file.profile.days = wrong;
    assert.ok(readBackup(JSON.stringify(file)).errors, JSON.stringify(wrong));
  }
  assert.deepEqual(cleanProfile({ days: { [ago(1)]: 'x', [ago(2)]: true } }).days, { [ago(2)]: true });
  delete file.profile.days;
  assert.equal('days' in readBackup(JSON.stringify(file)).data.profile, false);
});

// Twenty full days and, in between, ten of one small entry late in the evening.
const mixed = [
  ...history(20, 11, 2000, 2),
  ...Array.from({ length: 10 }, (_, i) => meal(ago(i + 1), 300, '21:00')),
];

test('averages, weeks, energy, times of day and learned shares compute without the days left out', () => {
  const used = countedMeals(mixed, profile(), NOW);
  const totals = dayTotals(used, TODAY);
  assert.equal(totals.size, 20);
  assert.ok([...totals.values()].every((total) => total.kcal === 2000));
  assert.equal(energyShares(totals, ago(91)).protein, energyShares(dayTotals(history(20, 11), TODAY), ago(91)).protein);
  assert.equal(daytimeShares(used, ago(91), TODAY)[2], 0);
  assert.equal(weekAverages(used, NOW).reduce((sum, week) => sum + week.days, 0), 20);
  assert.ok(weekAverages(used, NOW).every((week) => week.kcal === 2000));
  assert.equal(learnedShares(used, NOW).dinner, 0);
  assert.ok(learnedShares(mixed, NOW).dinner > 0);
});

test('the estimate of the need and its counts use only what counts', () => {
  const weights = Array.from({ length: 11 }, (_, i) => ({ day: ago(31 - i * 3), kg: 65 }));
  const found = balance({ meals: countedMeals(mixed, profile(), NOW), weights }, NOW);
  assert.deepEqual([found.days, found.total, found.kcal], [20, 31, 2000]);
  // Ten days that count of 31 are too small a share.
  const few = balance({ meals: countedMeals([...history(10, 22), ...mixed.slice(-10)], profile(), NOW), weights }, NOW);
  assert.match(few.missing.join(), /60 % der Tage \(bisher 10 von 31\)/);
});

test('„Für KI teilen“ lists such a day, marked, and computes without it', () => {
  const weights = Array.from({ length: 11 }, (_, i) => ({ day: ago(31 - i * 3), kg: 65 }));
  const text = aiReport({ meals: mixed, profile: profile({ weights }) }, NOW);
  assert.match(text, /- 28\.02\.2027: 300 kcal.*\(unvollständig, nicht mitgerechnet\)/);
  assert.doesNotMatch(text, /- 18\.02\.2027:.*unvollständig/);
  assert.match(text, /Im Mittel gegessen: 2\.000 kcal/);
});

test('breakfast, lunch and dinner from the week plan do not make a light day look incomplete', () => {
  const planned = (slot, time) => meal(ago(1), 200, time, {
    planned: { week: ago(3), day: ago(1), slot, n: 0 },
  });
  const all = [planned('breakfast', '08:00'), planned('lunch', '12:00'), planned('dinner', '19:00')];
  assert.equal(yesterday(all).looks, false);
  assert.equal(yesterday(all.slice(0, 2)).looks, true);
  assert.equal(yesterday([...all.slice(0, 2), meal(ago(1), 200, '19:00')]).looks, true);
  assert.equal(yesterday(all, profile({ days: { [ago(1)]: false } })).left, true);
});
