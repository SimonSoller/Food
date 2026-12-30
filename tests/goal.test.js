// The calculation of the daily goal, with invented people.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { cleanProfile, makeBackup, readBackup } from '../backup.js';
import { goalAt, goalOf, SPORT, WORK, withGoalLog } from '../goal.js';

const now = new Date('2027-03-01T12:00:00');
const BODY = { sex: 'f', born: 1987, height: 170, weight: 65, work: 'mixed', sport: 'none' };
const profile = (body = {}, goal = {}) => cleanProfile({ body: { ...BODY, ...body }, goal });
const goal = (body, own) => goalOf(profile(body, own), now);
const pair = (body, own) => { const g = goal(body, own); return [g.kcal, g.protein]; };

test('the control example, step by step', () => {
  const { kcal, protein, direction, steps } = goal();
  assert.deepEqual([kcal, protein, direction], [2250, 50, 'keep']);
  assert.deepEqual([steps.age, steps.basal, steps.factor, steps.weight, steps.perKg, steps.capped], [40, 1351.5, 1.65, 65, 0.8, false]);
  assert.equal(goal({}, { direction: 'lose' }).kcal, 1800);
  assert.equal(goal({}, { direction: 'gain' }).kcal, 2450);
});

test('sex, work and sport', () => {
  assert.equal(goal({ sex: 'm' }).steps.basal, 1517.5);
  assert.equal(goal({ sex: 'x' }).steps.basal, 1434.5);
  assert.deepEqual(Object.keys(WORK).map((work) => goal({ work }).steps.factor), [1.45, 1.65, 1.85, 2.2]);
  assert.deepEqual(Object.keys(SPORT).map((sport) => goal({ sport }).steps.factor), [1.65, 1.72, 1.78, 1.9]);
  assert.deepEqual(Object.keys(SPORT).map((sport) => goal({ sport }).protein), [50, 65, 80, 105]);
});

test('losing takes at most 500 kcal and never goes below the basal rate', () => {
  const large = goal({ sex: 'm', height: 195, weight: 130, work: 'heavy' }, { direction: 'lose' }).steps;
  assert.equal(large.target, large.daily - 500);
  for (const height of [100, 170, 250]) {
    for (const weight of [30, 65, 300]) {
      for (const born of [1900, 1950, 2009]) {
        const { steps } = goal({ height, weight, born, work: 'sit', sex: 'f' }, { direction: 'lose' });
        assert.ok(steps.kcal >= steps.basal && steps.kcal % 50 === 0);
      }
    }
  }
});

test('protein counts at most the weight at BMI 25, more from 65 years on, rounded to 5 g', () => {
  const heavy = goal({ weight: 120, sport: 'more' });
  assert.equal(heavy.steps.capped, true);
  assert.equal(Math.round(heavy.steps.weight * 100) / 100, 72.25);
  assert.equal(heavy.protein, 115);
  assert.equal(goal({ born: 1962 }).protein, 65); // 65 years: 1.0 g
  assert.equal(goal({ born: 1963 }).protein, 50);
  assert.equal(goal({ born: 1962, sport: 'one' }).protein, 65);
  assert.equal(goal({ born: 1962, sport: 'two' }).protein, 80);
});

test('under 18 nothing is calculated; what was typed still counts', () => {
  assert.deepEqual(pair({ born: 2010 }), [null, null]);
  assert.equal(goal({ born: 2010 }).steps.underAge, true);
  assert.equal(goal({ born: 2009 }).steps.underAge, false);
  assert.ok(goal({ born: 2009 }).kcal > 0);
  assert.deepEqual(pair({ born: 2015 }, { kcal: 1500 }), [1500, null]);
});

test('with something missing there is no number for it, never a guessed one', () => {
  for (const name of ['born', 'height', 'weight', 'sport']) assert.deepEqual(pair({ [name]: null }), [null, null], name);
  for (const name of ['sex', 'work']) assert.deepEqual(pair({ [name]: null }), [null, 50], name);
  assert.deepEqual(goal({ sex: null, work: null }).steps.missing, ['sex', 'work']);
});

test('a number typed by hand wins for its field; switched off only typed numbers count', () => {
  assert.deepEqual(pair({}, { kcal: 1999 }), [1999, 50]);
  assert.deepEqual(pair({}, { protein: 111 }), [2250, 111]);
  assert.deepEqual(pair({}, { auto: false }), [null, null]);
  assert.deepEqual(pair({}, { auto: false, kcal: 1999 }), [1999, null]);
  assert.equal(goal({}, { auto: false }).steps, null);
});

test('a profile and a backup from before are read, and calculate from then on', () => {
  const old = cleanProfile({ goal: { kcal: 2000, protein: null, direction: 'keep' } });
  assert.equal(old.goal.auto, true);
  assert.deepEqual(old.body, { sex: null, born: null, height: null, weight: null, work: null, sport: null });
  assert.deepEqual(goalOf(old, now).kcal, 2000);
  const file = JSON.stringify({ app: 'food', version: 1, meals: [], dishes: [], prepared: [], profile: { goal: { kcal: 2000 } } });
  assert.deepEqual(readBackup(file).data.profile.body, old.body);
});

test('sport as version 2 stored it keeps a goal, in a profile and in a backup', () => {
  for (const [before, after] of [['some', 'two'], ['much', 'more'], ['none', 'none']]) {
    const stored = cleanProfile({ body: { ...BODY, sport: before } });
    assert.equal(stored.body.sport, after);
    assert.ok(goalOf(stored, now).kcal > 0);
    const file = JSON.stringify({ app: 'food', version: 1, meals: [], dishes: [], prepared: [], profile: { body: { ...BODY, sport: before } } });
    assert.equal(readBackup(file).data.profile.body.sport, after);
  }
});

test('a backup carries the body data; implausible values are refused and repaired', () => {
  const made = makeBackup({ meals: [], dishes: [], prepared: [], profile: profile({ weight: 65.5 }, { auto: false }) }, now);
  const { data } = readBackup(JSON.stringify(made));
  assert.deepEqual(data.profile.body, { ...BODY, weight: 65.5 });
  assert.equal(data.profile.goal.auto, false);
  const wrong = { sex: 'q', born: 1500, height: 20, weight: 900, work: 'x', sport: 2 };
  assert.ok(Object.values(cleanProfile({ body: wrong }).body).every((value) => value === null));
  made.profile.body = wrong;
  assert.ok(readBackup(JSON.stringify(made)).errors.length);
});

const logBody = { sex: 'f', born: 1987, height: 170, weight: 65, work: 'mixed', sport: 'none' };
const logged = (profile, at) => withGoalLog(profile, new Date(at));

test('the history of the goal: one entry a day, the last counts, nothing while nothing changes', () => {
  const start = cleanProfile({ body: logBody });
  const one = logged(start, '2027-01-05T09:00:00');
  assert.deepEqual(one.goalLog, [{ day: '2027-01-05', kcal: 2250, protein: 50 }]);
  assert.equal(logged(one, '2027-01-05T23:59:00'), one);
  assert.equal(logged(one, '2027-02-01T12:00:00'), one);
  const twice = logged({ ...one, goal: { ...one.goal, kcal: 1900 } }, '2027-01-06T08:00:00');
  const again = logged({ ...twice, goal: { ...twice.goal, kcal: 1800 } }, '2027-01-06T20:00:00');
  assert.deepEqual(again.goalLog.map((e) => [e.day, e.kcal]), [['2027-01-05', 2250], ['2027-01-06', 1800]]);
  // Taken back on the same day: as if it had never been.
  assert.deepEqual(logged({ ...again, goal: { ...again.goal, kcal: null } }, '2027-01-06T21:00:00').goalLog, one.goalLog);
  assert.deepEqual([goalAt(again.goalLog, '2027-01-04'), goalAt(again.goalLog, '2027-01-05').kcal, goalAt(again.goalLog, '2028-01-01').kcal],
    [null, 2250, 1800]);
});

test('no goal writes nothing; a goal that goes away is noted; a new year counts; a wrong clock is mended', () => {
  const empty = cleanProfile({});
  assert.equal(logged(empty, '2027-01-05T12:00:00'), empty);
  const one = logged(cleanProfile({ body: logBody }), '2027-12-31T23:00:00');
  const off = logged({ ...one, goal: { ...one.goal, auto: false } }, '2028-01-01T00:05:00');
  assert.deepEqual(off.goalLog.at(-1), { day: '2028-01-01', kcal: null, protein: null });
  // A year older: less by the formula.
  const older = logged(one, '2028-01-01T00:05:00');
  assert.equal(older.goalLog.length, goalOf(one, new Date('2028-01-01T12:00:00')).kcal === one.goalLog[0].kcal ? 1 : 2);
  const ahead = { ...one, goalLog: [{ day: '2029-01-01', kcal: 1, protein: 1 }] };
  assert.deepEqual(logged(ahead, '2027-12-31T12:00:00').goalLog, one.goalLog);
});

test('the history survives a backup; bad entries are left out and old backups have none', () => {
  const profile = logged(cleanProfile({ body: logBody }), '2027-01-05T09:00:00');
  assert.deepEqual(cleanProfile(JSON.parse(JSON.stringify(profile))).goalLog, profile.goalLog);
  assert.deepEqual(cleanProfile({ goalLog: [{ day: 'x', kcal: 1 }, null, { day: '2027-01-02', kcal: -4, protein: 'a' }] }).goalLog,
    [{ day: '2027-01-02', kcal: null, protein: null }]);
  assert.deepEqual(cleanProfile({}).goalLog, []);
});
