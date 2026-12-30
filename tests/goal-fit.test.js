// The goal adjusted after the entries: the rules of the offer, the goal with it, the backup and what is shared.
// All values are invented.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { aiReport } from '../aireport.js';
import { cleanProfile, makeBackup, readBackup } from '../backup.js';
import { addDays, dayKey } from '../days.js';
import { goalOf, withGoalFit, withGoalLog } from '../goal.js';
import { balance, fitOffer, formulaOf } from '../stats.js';

const NOW = new Date('2027-03-01T12:00:00');
const TODAY = dayKey(NOW);
// Basal rate 1,351.5, formula for keeping the weight 2,230 (shown as 2,250), goal 2,250.
const BODY = { sex: 'f', born: 1987, height: 170, weight: 65, work: 'mixed', sport: 'none' };
const profile = (extra = {}) => cleanProfile({ body: BODY, ...extra });

/** Two meals on each of the last `days` days and the same weight every third day: the estimate is `kcal`. */
function data(kcal, extra, days = 90) {
  const meals = [];
  const weights = [];
  for (let ago = days; ago >= 1; ago -= 1) {
    const day = addDays(TODAY, -ago);
    if (ago % 3 === 0) weights.push({ day, kg: 65 });
    for (const [id, at] of [['a', '08:00'], ['b', '18:00']]) {
      meals.push({ id: `${id}${ago}`, at: `${day}T${at}:00`, source: 'hand', name: 'Testbrei', portion: 1, state: 'estimated',
        items: [{ name: 'Testbrei', grams: 500, kcal100: kcal / 10, protein100: 8, carbs100: 20, fat100: 5 }] });
    }
  }
  return { meals, profile: profile({ weights, ...extra }) };
}

const offerOf = ({ meals, profile: own }) => fitOffer(balance({ meals, weights: own.weights }, NOW), own, NOW);

test('the offer stores the difference to the formula and shows the goal before and after', () => {
  assert.deepEqual(offerOf(data(2500)), { fit: { kcal: 250, day: TODAY }, need: 2250, estimate: 2500, from: 2250, to: 2500 });
  assert.deepEqual(offerOf(data(1950)), { fit: { kcal: -300, day: TODAY }, need: 2250, estimate: 1950, from: 2250, to: 1950 });
  const lose = offerOf(data(2600, { goal: { direction: 'lose' } }));
  assert.deepEqual([lose.from, lose.to], [1800, 2100]);
  const gain = offerOf(data(1950, { goal: { direction: 'gain' } }));
  assert.deepEqual([gain.from, gain.to], [2450, 2100]);
});

test('no offer unless the estimate is clearly off and the goal is calculated', () => {
  assert.equal(offerOf(data(2400)), null); // within the range of 150
  assert.equal(offerOf(data(2500, {}, 20)), null); // too short
  assert.equal(offerOf(data(500)), null); // not usable
  assert.equal(offerOf(data(2500, { goal: { kcal: 2000 } })), null);
  assert.equal(offerOf(data(2500, { goal: { auto: false } })), null);
  assert.equal(offerOf(data(2500, { body: { ...BODY, born: 2012 } })), null);
  assert.equal(offerOf(data(2500, { body: { ...BODY, work: null } })), null);
});

test('too far from the formula, or below the basal rate, is not offered but said', () => {
  assert.deepEqual(offerOf(data(3000)), { why: 'far' });
  assert.deepEqual(offerOf({ ...data(1400), profile: profile({ weights: data(1400).profile.weights,
    body: { ...BODY, work: 'sit', weight: 80 } }) }), { why: 'far' });
});

test('no offer and no note on data older than two weeks', () => {
  const at = (kcal, meals, weights) => {
    const full = data(kcal, {}, 120);
    const before = (days) => addDays(TODAY, -days);
    return offerOf({
      meals: full.meals.filter((meal) => meal.at.slice(0, 10) <= before(meals)),
      profile: { ...full.profile, weights: full.profile.weights.filter(({ day }) => day <= before(weights)) },
    });
  };
  assert.ok(at(2500, 14, 12).fit);
  assert.equal(at(2500, 15, 1), null);
  assert.equal(at(2500, 1, 16), null);
  assert.equal(at(3200, 15, 1), null);
});

test('after taking it over: again only after 28 days, and it replaces the difference', () => {
  const after = (days, kcal) => offerOf(data(kcal, { goalFit: { kcal: 250, day: addDays(TODAY, -days) } }));
  assert.equal(after(27, 2800), null);
  const again = after(28, 2750);
  assert.deepEqual([again.fit.kcal, again.need, again.to], [500, 2500, 2750]);
  assert.equal(after(28, 2600), null); // within the range of what counts now
  assert.deepEqual(after(40, 2250).fit, { kcal: 0, day: TODAY }); // back to the formula
  assert.equal(after(-3, 2800).fit.kcal, 550); // a day from a wrong clock holds nothing back
});

test('the goal moves with the body and „Mein Ziel“, protein stays, and never goes below the basal rate', () => {
  const own = profile({ goalFit: { kcal: 250, day: TODAY } });
  assert.deepEqual([goalOf(own, NOW).kcal, goalOf(own, NOW).protein], [2500, goalOf(profile(), NOW).protein]);
  assert.equal(formulaOf(own, NOW).value, 2250); // the estimate is compared with the plain formula
  const heavier = { ...own, body: { ...own.body, weight: 75 } };
  assert.equal(goalOf(heavier, NOW).kcal, goalOf(profile({ body: { ...BODY, weight: 75 } }), NOW).kcal + 250);
  assert.equal(goalOf({ ...own, goal: { ...own.goal, direction: 'lose' } }, NOW).kcal, 2000);
  assert.equal(goalOf({ ...own, goal: { ...own.goal, direction: 'gain' } }, NOW).kcal, 2750);
  assert.equal(goalOf({ ...own, goal: { ...own.goal, kcal: 1900 } }, NOW).kcal, 1900);
  // A stored difference that no longer fits the formula stays within a quarter of it.
  const far = goalOf(profile({ goalFit: { kcal: -1500, day: TODAY } }), NOW);
  assert.equal(far.kcal, 1650);
  assert.ok(far.kcal >= far.steps.basal);
  assert.deepEqual(withGoalFit(own, null), profile());
});

test('the history of the goal follows', () => {
  const before = withGoalLog(profile(), new Date('2027-02-28T12:00:00'));
  const after = withGoalLog(withGoalFit(before, { kcal: 250, day: TODAY }), NOW);
  assert.deepEqual(after.goalLog.map((entry) => entry.kcal), [2250, 2500]);
});

test('a backup carries it; a wrong one is dropped, old backups have none', () => {
  const fit = { kcal: -150, day: '2027-02-03' };
  const file = makeBackup({ meals: [], dishes: [], prepared: [], profile: profile({ goalFit: fit }) }, NOW);
  assert.deepEqual(readBackup(JSON.stringify(file)).data.profile.goalFit, fit);
  for (const wrong of [null, 'x', 150, {}, { kcal: 9000, day: '2027-02-03' }, { kcal: 1.5, day: '2027-02-03' },
    { kcal: '150', day: '2027-02-03' }, { kcal: 150, day: '2027-02-30' }, { kcal: 150 }]) {
    file.profile.goalFit = wrong;
    const read = readBackup(JSON.stringify(file));
    assert.equal(read.errors, undefined, JSON.stringify(wrong));
    assert.equal('goalFit' in read.data.profile, false, JSON.stringify(wrong));
  }
  assert.equal('goalFit' in cleanProfile({}), false);
});

test('„Für KI teilen“ names the difference', () => {
  const own = profile({ goalFit: { kcal: -300, day: '2027-02-03' } });
  const text = aiReport({ meals: [], profile: own }, NOW);
  assert.match(text, /Angepasst nach meinen Einträgen am 03\.02\.2027 \(gemessener Bedarf minus Formel\): -300 kcal, also 1\.930 kcal/);
  assert.match(text, /Auf 50 kcal gerundet: 1\.950 kcal/);
  assert.doesNotMatch(aiReport({ meals: [], profile: profile() }, NOW), /Angepasst/);
});
