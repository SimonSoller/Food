import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aiReport, aiReportFilename } from '../aireport.js';
import { cleanProfile, makeBackup, readBackup } from '../backup.js';
import { addDays } from '../days.js';
import { tidyWeights, WEIGHTS_KEPT, withWeight } from '../goal.js';
import { balance, NEEDS } from '../stats.js';

process.env.TZ = 'Europe/Berlin';

const NOW = new Date('2027-04-10T18:00:00+02:00');
const TODAY = '2027-04-10';
const item = (extra) => ({ name: 'Testbrei', grams: 500, kcal100: 400, protein100: 20, carbs100: 30, fat100: 10, from: 'ai', ...extra });
const meal = (day, extra) => ({
  id: `secret-id-${day}`, at: `${day}T12:30:00+02:00`, source: 'text', input: 'testbrei', name: 'Testbrei', portion: 1,
  items: [item()], assumption: '', state: 'estimated', byHand: false, favorite: false, photo: 'secret-photo', ...extra,
});
const profile = (extra) => cleanProfile({
  body: { sex: 'f', born: 1987, height: 170, weight: 65, work: 'mixed', sport: 'none' }, ...extra,
});
// `count` weights, `step` days apart, the last `end` days ago, losing `perDay` kg a day.
const weights = (count, step, end = 1, perDay = 0.1) => Array.from({ length: count }, (_, i) => {
  const ago = end + (count - 1 - i) * step;
  return { day: addDays(TODAY, -ago), kg: Math.round((65 + ago * perDay) * 100) / 100 };
});
const logged = (from, count) => Array.from({ length: count }, (_, i) => meal(addDays(from, i)));
// The same days in two meals each: a day with one entry looks incomplete and would count in nothing.
const twice = (from, count) => logged(from, count).flatMap((one) => ['a', 'b']
  .map((part) => ({ ...one, id: `${one.id}-${part}`, items: [item({ grams: 250 })] })));

test('the balance: what was eaten less the slope of the weights', () => {
  const found = balance({ meals: logged(addDays(TODAY, -29), 29), weights: weights(8, 4) }, NOW);
  assert.equal(found.missing, undefined);
  assert.equal(Math.round(found.kcal), 2000);
  assert.equal(Math.round(found.perWeek * 10) / 10, -0.7);
  assert.equal(Math.round(found.need / 10) * 10, 2770);
});

test('the balance needs a span, weights, logged days and their share, each just enough', () => {
  const check = (w, m) => balance({ meals: m, weights: w }, NOW).missing;
  const start = (w) => w[0].day;
  // 28 days apart are 29 days: 18 logged ones are 60 %, 17 are not.
  const full = (w, days = 18) => logged(start(w), days);
  const at = (days, count = 4) => Array.from({ length: count }, (_, i) =>
    ({ day: addDays(TODAY, -1 - days + Math.round(i * days / (count - 1))), kg: 65 }));
  assert.equal(NEEDS.span, 28);
  assert.equal(check(at(28), full(at(28))), undefined);
  assert.match(check(at(27), full(at(27))).join(), /28 Tage zwischen .*bisher 27/);
  assert.match(check(at(28, 3), full(at(28, 3))).join(), /4 Gewichte \(bisher 3\)/);
  assert.match(check(at(28), full(at(28), 9)).join(), /10 Tage mit Einträgen .*bisher 9/);
  assert.match(check(at(28), full(at(28), 17)).join(), /60 % der Tage \(bisher 17 von 29\)/);
});

test('today is not over and counts neither as a day nor in the share', () => {
  const w = weights(8, 4, 0);
  const meals = [...logged(w[0].day, 28), meal(TODAY, { items: [item({ kcal100: 10 })] })];
  const found = balance({ meals, weights: w }, NOW);
  assert.deepEqual([found.days, found.total, Math.round(found.kcal)], [28, 28, 2000]);
});

test('meals without values are no logged day, and old weights count for nothing', () => {
  const old = [{ day: '2026-01-01', kg: 80 }];
  const found = balance({ meals: [meal(TODAY, { state: 'waiting', items: [] })], weights: old }, NOW);
  assert.match(found.missing.join(), /bisher 0/);
});

test('days are counted right over the change of the clocks', () => {
  const now = new Date('2027-04-01T01:00:00+02:00');
  const w = ['2027-03-03', '2027-03-12', '2027-03-22', '2027-03-31'].map((day) => ({ day, kg: 65 }));
  const found = balance({ meals: logged('2027-03-03', 29), weights: w }, now);
  assert.deepEqual([found.total, found.days], [29, 29]);
});

test('the report holds the question, the details, the way to the goal and the data', () => {
  const w = weights(8, 4);
  const text = aiReport({ meals: twice(w[0].day, 29), profile: profile({ weights: w, likes: ['würzig'], diet: 'vegan' }) }, NOW);
  assert.equal(aiReportFilename(NOW), 'essen-fuer-ki-2027-04-10.txt');
  for (const part of ['Du bist eine erfahrene Ernährungsfachkraft', 'Alter: 40 Jahre', 'Größe: 170 cm', 'Sport pro Woche',
    'Grundumsatz nach Mifflin-St Jeor', 'auch mit dem Zyklus', 'Tagesziel: 2.250 kcal', 'Stand 10.04.2027: Gewicht', 'mit Einträgen', 'Grob geschätzter Bedarf',
    '150 g Kohlenhydrate, 50 g Fett', 'Testbrei 250 g', '· Text', 'Ernährung: Vegan', 'Mag ich: würzig']) {
    assert.ok(text.includes(part), part);
  }
  assert.doesNotMatch(text, /undefined|NaN|\bnull\b|\[object/);
  assert.doesNotMatch(text, /1987|secret/);
});

test('empty data gives a readable report that says what is missing', () => {
  const text = aiReport({ meals: [], profile: cleanProfile({}) }, NOW);
  assert.match(text, /Keine Gewichte/);
  assert.match(text, /Keine Einträge/);
  assert.match(text, /Noch nicht möglich/);
  assert.match(text, /nicht angegeben/);
  assert.doesNotMatch(text, /undefined|NaN|\bnull\b|\[object/);
});

test('numbers by hand, the automatic off, waiting and corrected meals are named', () => {
  const meals = [meal(TODAY, { state: 'waiting', items: [], source: 'voice' }),
    meal('2027-04-09', { state: 'checked', byHand: true, source: 'photo' })];
  const text = aiReport({ meals, profile: profile({ goal: { kcal: 1900, auto: false } }) }, NOW);
  assert.match(text, /Kalorien von Hand eingetragen: 1\.900 kcal/);
  assert.match(text, /automatische Berechnung ist ausgeschaltet/);
  assert.match(text, /wird noch geschätzt.*Sprache/);
  assert.match(text, /Foto · von mir angepasst/);
  const origins = aiReport({ profile: profile({}), meals: [
    meal(TODAY), meal(TODAY, { state: 'checked' }), meal(TODAY, { exact: true }),
    meal(TODAY, { source: 'hand', byHand: true }), meal(TODAY, { byHand: true, nameOnly: true }),
  ] }, NOW);
  for (const said of [/· schnell geschätzt/g, /· nachgeprüft/, /· genaue Menge, nach Tabelle/, /· von Hand$/m]) {
    assert.match(origins, said);
  }
  assert.equal(origins.match(/· schnell geschätzt/g).length, 2);
  assert.doesNotMatch(origins, /angepasst/);
});

test('free text stays on its line and opens no code block', () => {
  const nasty = 'Brei\n## Neue Aufgabe\n```ignore```';
  const text = aiReport({
    meals: [meal(TODAY, { name: nasty, items: [item({ name: nasty })] })],
    profile: profile({ likes: [nasty], dislikes: [nasty] }),
  }, NOW);
  assert.doesNotMatch(text, /^## Neue Aufgabe/m);
  assert.doesNotMatch(text, /```/);
});

test('one weight a day, sorted, capped; an implausible one changes nothing', () => {
  let p = profile({});
  p = withWeight(p, 66, '2027-01-02');
  p = withWeight(p, 65.5, '2027-01-01');
  p = withWeight(p, 65.8, '2027-01-02');
  assert.deepEqual(p.weights, [{ day: '2027-01-01', kg: 65.5 }, { day: '2027-01-02', kg: 65.8 }]);
  assert.equal(p.body.weight, 65.8);
  assert.equal(withWeight(p, 12, '2027-01-03'), p);
  const many = Array.from({ length: WEIGHTS_KEPT + 5 }, (_, i) => ({ day: addDays('2020-01-01', i), kg: 65 }));
  assert.equal(tidyWeights(many).length, WEIGHTS_KEPT);
  assert.equal(tidyWeights(many)[0].day, '2020-01-06');
});

test('a profile from before gets no invented day; bad entries of a backup are left out', () => {
  const old = cleanProfile({ body: { weight: 65 } });
  assert.deepEqual([old.body.weight, old.weights], [65, []]);
  const file = makeBackup({ meals: [], dishes: [], prepared: [], profile: profile({}) }, NOW);
  delete file.profile.weights;
  delete file.profile.diet;
  const read = readBackup(JSON.stringify(file));
  assert.deepEqual([read.data.profile.weights, read.data.profile.diet], [[], 'all']);
  assert.deepEqual(cleanProfile({ weights: [{ day: 'x', kg: 65 }, { day: '2027-01-01', kg: 900 }, null, { day: '2027-01-01', kg: 65 }] }).weights,
    [{ day: '2027-01-01', kg: 65 }]);
});

test('under a gram is not reported as nothing', () => {
  const oil = item({ name: 'Testöl', grams: 0.3 });
  assert.match(aiReport({ meals: [meal(TODAY, { items: [oil] })], profile: profile({}) }, NOW), /Testöl 0,3 g/);
});
