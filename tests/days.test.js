import test from 'node:test';
import assert from 'node:assert/strict';
import {
  addDays, dayKey, dayList, emptyDay, favorites, isoLocal, mealsOf, newId, repeat, repeatables, weekAverages,
} from '../days.js';

process.env.TZ = 'Europe/Berlin';

let ids = 0;
const meal = (at, kcal = 100, extra = {}) => ({
  id: `m${(ids += 1)}`, at, source: 'text', input: '', name: `Essen ${kcal}`, portion: 1,
  items: [{ name: 'Testbrei', grams: 100, kcal100: kcal, protein100: kcal / 10, from: 'hand' }],
  assumption: '', state: 'estimated', byHand: false, favorite: false, photo: null, ...extra,
});
const waiting = (at) => meal(at, 0, { state: 'waiting', items: [] });
const noon = (day) => `${day}T12:00:00+01:00`;

test('the day is the local one, also around midnight', () => {
  assert.equal(dayKey('2027-01-05T23:59:59+01:00'), '2027-01-05');
  assert.equal(dayKey('2027-01-06T00:00:00+01:00'), '2027-01-06');
  assert.equal(dayKey('2027-01-05T23:30:00Z'), '2027-01-06');
  assert.equal(dayKey(new Date(2027, 2, 28, 0, 0)), '2027-03-28');
});

test('adding days crosses months, years, leap days and the clock changes', () => {
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2027-01-01', -1), '2026-12-31');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2027-03-27', 2), '2027-03-29');
  assert.equal(addDays('2027-10-30', 2), '2027-11-01');
});

test('the ISO text carries the local offset', () => {
  assert.equal(isoLocal(new Date('2027-01-05T06:40:00Z')), '2027-01-05T07:40:00+01:00');
  assert.equal(isoLocal(new Date('2027-07-05T06:40:09Z')), '2027-07-05T08:40:09+02:00');
  process.env.TZ = 'America/St_Johns';
  assert.equal(isoLocal(new Date('2027-01-05T06:40:00Z')), '2027-01-05T03:10:00-03:30');
  process.env.TZ = 'Europe/Berlin';
});

test('ids are unique, also without randomUUID', (t) => {
  assert.ok(newId('m').startsWith('m-'));
  assert.notEqual(newId('m'), newId('m'));
  t.mock.method(crypto, 'randomUUID', () => undefined);
  assert.match(newId('p'), /^p-[a-z0-9-]+$/);
  assert.notEqual(newId('p'), newId('p'));
});

test('meals of a day are sorted, the list of days is newest first', () => {
  const meals = [
    meal(noon('2027-01-05'), 300), meal('2027-01-05T07:00:00+01:00', 200, { portion: 2 }), meal(noon('2027-01-06'), 100),
    waiting(noon('2027-01-07')),
  ];
  assert.deepEqual(mealsOf(meals, '2027-01-05').map((m) => m.id), [meals[1].id, meals[0].id]);
  const list = dayList(meals);
  assert.deepEqual(list.map((d) => [d.day, d.kcal, d.protein, d.waiting]), [
    ['2027-01-07', 0, 0, 1], ['2027-01-06', 100, 10, 0], ['2027-01-05', 700, 70, 0],
  ]);
  assert.equal(meals[0].at, noon('2027-01-05'));
});

test('weeks run Monday to Sunday, also over the new year', () => {
  const meals = [
    meal(noon('2026-12-27'), 500), // Sunday
    meal(noon('2026-12-28'), 100), // Monday
    meal(noon('2027-01-03'), 300), // Sunday of the same week
    meal(noon('2027-01-04'), 700),
  ];
  const weeks = weekAverages(meals, new Date('2027-02-01T12:00:00+01:00'));
  assert.deepEqual(weeks.map((w) => [w.from, w.to, w.days, w.kcal, w.protein]), [
    ['2027-01-04', '2027-01-10', 1, 700, 70],
    ['2026-12-28', '2027-01-03', 2, 200, 20],
    ['2026-12-21', '2026-12-27', 1, 500, 50],
  ]);
  assert.ok(weeks.every((w) => !('partial' in w)));
});

test('only logged days count: waiting and empty meals do not', () => {
  const now = new Date('2027-02-01T12:00:00+01:00');
  const meals = [
    meal(noon('2027-01-04'), 400), waiting(noon('2027-01-04')), waiting(noon('2027-01-05')),
    meal(noon('2027-01-06'), 0, { source: 'photo', items: [] }),
  ];
  assert.deepEqual(weekAverages(meals, now).map((w) => [w.days, w.kcal]), [[1, 400]]);
  assert.deepEqual(weekAverages([waiting(noon('2027-01-12'))], now), []);
});

test('today is left out unless it is the only day of the week', () => {
  const now = new Date('2027-01-06T13:00:00+01:00');
  const today = meal(noon('2027-01-06'), 100);
  const both = weekAverages([meal(noon('2027-01-05'), 900), today], now);
  assert.deepEqual(both.map((w) => [w.days, w.kcal, w.partial]), [[1, 900, undefined]]);
  assert.deepEqual(weekAverages([today], now).map((w) => [w.days, w.kcal, w.partial]), [[1, 100, true]]);
});

test('earlier meals are offered once each, newest first', () => {
  const two = [
    { name: 'A', grams: 1, kcal100: 1, protein100: 0 }, { name: 'B', grams: 2, kcal100: 2, protein100: 0 },
  ];
  const meals = [
    meal(noon('2027-01-01'), 100, { name: 'Zwei', items: two }),
    meal(noon('2027-01-02'), 100, { name: 'ZWEI!', items: [...two].reverse() }),
    meal(noon('2027-01-03'), 200, { favorite: true }),
    meal(noon('2027-01-04'), 200),
    waiting(noon('2027-01-05')),
  ];
  assert.deepEqual(repeatables(meals).map((m) => m.id), [meals[3].id, meals[1].id]);
  assert.equal(repeatables(meals, 1).length, 1);
  assert.deepEqual(favorites(meals).map((m) => m.id), [meals[2].id]);
});

test('repeating copies the meal with a new id and time, but not as favorite', () => {
  const original = meal(noon('2027-01-03'), 200, {
    favorite: true, byHand: true, state: 'checked', photo: 'x', portion: 1.5, review: { reason: 'r' },
  });
  const before = structuredClone(original);
  const again = repeat(original, new Date('2027-01-08T19:00:00+01:00'));
  assert.notEqual(again.id, original.id);
  assert.equal(again.at, '2027-01-08T19:00:00+01:00');
  assert.deepEqual([again.name, again.portion, again.state, again.byHand, again.favorite, again.photo],
    [original.name, 1.5, 'checked', true, false, null]);
  assert.ok(!('review' in again));
  assert.deepEqual(again.items, original.items);
  assert.notEqual(again.items[0], original.items[0]);
  assert.deepEqual(original, before);
});

test('the day offered for adding: the newest empty one before today, else yesterday', () => {
  const now = new Date(2027, 0, 10, 12);
  const on = (...days) => days.map((day) => ({ at: `2027-01-${day}T12:00:00+01:00` }));
  assert.equal(emptyDay([], now), '2027-01-09');
  assert.equal(emptyDay(on('10', '09', '08'), now), '2027-01-07');
  assert.equal(emptyDay(on('09', '07'), now), '2027-01-08');
  assert.equal(emptyDay(on('09', '08', '07', '06', '05', '04', '03'), now), '2027-01-09');
});
