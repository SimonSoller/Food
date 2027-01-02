import assert from 'node:assert/strict';
import { test } from 'node:test';
import { isoLocal, repeat } from '../days.js';
import {
  addWeek, batchOf, cleanWeeks, cookingOn, dayDone, entriesFor, entriesOf, entryAt, entryKey, firstDay, isOpen, MAX_WEEKS, mealOf,
  nameFor, planFor, plannedMeal, presetPerson, readWeek, recipeRows, shownWeek, weekForToday, writeWeek,
} from '../week.js';
import { sampleWeek } from './week-sample.js';

process.env.TZ = 'Europe/Berlin';

const read = (change) => readWeek(JSON.stringify(sampleWeek(change)));
const plan = (change) => {
  const result = read(change);
  assert.deepEqual(result.errors, undefined);
  return result.data;
};
const errors = (change) => read(change).errors ?? [];
const week = (extra = {}, change) => ({ plan: plan(change), me: 'a', ticked: {}, own: [], skipped: {}, ...extra });
const NOW = new Date('2027-02-01T12:00:00+01:00');

test('a week file comes back as it was written, and nothing unknown gets in', () => {
  const data = plan((w) => {
    w.secret = 'GEHEIM';
    w.dishes[0].portions.a.items[0].secret = 'GEHEIM';
    w.goods[0].secret = 'GEHEIM';
    w.me = 'GEHEIM';
  });
  assert.ok(!writeWeek(data).includes('GEHEIM'));
  assert.deepEqual(readWeek(writeWeek(data)), { data });
  assert.equal(data.dishes[2].minutes, 0);
  assert.deepEqual(data.days[1].notes, []);
});

test('what is no week file is refused with a German message', () => {
  assert.match(readWeek('{').errors[0], /kein lesbarer/);
  assert.match(readWeek('{"app":"food"}').errors[0], /kein Wochenplan/);
  assert.match(errors((w) => { w.version = 2; })[0], /neueren Version/);
  assert.match(readWeek('x'.repeat(3_000_000)).errors[0], /zu groß/);
});

test('errors name the place, never the content', () => {
  const found = errors((w) => { w.dishes[1].portions.a.items[1].grams = 'viel'; });
  assert.deepEqual(found, ['Gericht 2: „portions.a.items[2].grams“ ist ungültig.']);
  assert.ok(!found.join().includes('Testschinken'));
});

test('references, doubles, days outside and ranges are refused', () => {
  const cases = [
    (w) => { w.days[0].meals[0].dish = 'fehlt'; },
    (w) => { w.dishes[0].portions.c = w.dishes[0].portions.a; },
    (w) => { w.dishes[1].id = 'brei'; },
    (w) => { w.people[1].id = 'a'; },
    (w) => { w.people = []; },
    (w) => { w.people.push({ id: 'c', name: 'Cem' }); },
    (w) => { w.days[1].day = '2027-02-01'; },
    (w) => { w.days[1].day = '2027-02-20'; },
    (w) => { w.days = []; },
    (w) => { w.days[0].meals[1].cook = '2027-02-02'; },
    (w) => { w.days[0].meals[1].cook = '2027-01-01'; },
    (w) => { w.days[0].meals[0].slot = 'brunch'; },
    (w) => { w.goods[0].each = 0; },
    (w) => { w.goods[1].items = ['testkartoffel']; },
    (w) => { w.goods[0].shelf = 'keller'; },
    (w) => { w.dishes[0].portions.a.items = []; },
    (w) => { w.dishes[0].portions.a.items[0].name = ' '; },
    (w) => { delete w.dishes[0].portions.a.items[0].from; },
    (w) => { w.dishes[0].portions = {}; },
    (w) => { w.start = '2027-02-30'; },
    (w) => { w.shopping = ['2027-01-30', '2027-01-30']; },
    (w) => { w.extras[0].day = '2028-01-01'; },
  ];
  cases.forEach((change, i) => assert.ok(errors(change).length, `case ${i}`));
  assert.ok(errors((w) => { for (let i = 0; i < 20; i += 1) w.days[0].meals[0].dish = 'fehlt'; }).length <= 5);
});

test('the meals of a day come by time of day, with their place in the file', () => {
  const entries = entriesOf(plan());
  assert.deepEqual(entries.filter((e) => e.day === '2027-02-01').map((e) => [e.slot, e.n]),
    [['breakfast', 0], ['lunch', 1], ['snack', 3], ['dinner', 2]]);
  // Anna has no portion of the snack.
  assert.equal(entriesFor(week()).filter((e) => e.day === '2027-02-01').length, 3);
  assert.equal(entriesFor(week({ me: 'b' })).filter((e) => e.day === '2027-02-01').length, 4);
  assert.equal(nameFor(entryAt(plan(), '2027-02-01', 1), 'b'), 'Testtopf ohne Schinken');
});

test('a planned meal is an ordinary meal with a copy, done as long as it is there', () => {
  const w = week({}, (x) => { x.dishes[1].portions.a.items[0].from = 'hand'; });
  const entry = entryAt(w.plan, '2027-02-01', 1);
  const meal = plannedMeal(w, entry, { portion: 0.5, now: NOW });
  assert.equal(meal.source, 'planned');
  assert.equal(meal.state, 'checked');
  assert.equal(meal.at, isoLocal(NOW));
  assert.equal(meal.portion, 0.5);
  assert.deepEqual(meal.planned, { week: '2027-02-01', day: '2027-02-01', slot: 'lunch', n: 1 });
  assert.equal(meal.items[0].from, 'shared');
  meal.items[0].grams = 1;
  assert.equal(w.plan.dishes[1].portions.a.items[0].grams, 250);
  assert.ok(isOpen([], w, entry));
  assert.equal(mealOf([meal], w, entry), meal);
  assert.ok(!isOpen([meal], w, entry));
  assert.ok(isOpen([], w, entry), 'deleted again');
  assert.ok(!isOpen([], { ...w, skipped: { [entryKey(entry)]: true } }, entry));
  // „nochmal“ and favourites carry no mark.
  assert.equal('planned' in repeat(meal, NOW), false);
});

test('a meal of a past day is entered on that day, at the time of its slot', () => {
  const w = week({ me: 'b' });
  const at = (n, now = '2027-02-03T09:00:00+01:00') => plannedMeal(w, entryAt(w.plan, '2027-02-01', n), { now: new Date(now) }).at;
  assert.deepEqual([0, 1, 3, 2].map((n) => at(n)), ['08:00', '12:30', '16:00', '19:00'].map((t) => `2027-02-01T${t}:00+01:00`));
  assert.equal(at(2, '2027-02-01T21:15:00+01:00'), '2027-02-01T21:15:00+01:00');
  assert.equal(at(2, '2027-02-02T00:10:00+01:00'), '2027-02-01T19:00:00+01:00');
});

test('two weeks meet: notes and cooking of both, meals of the later one', () => {
  const old = week();
  const next = week({ me: 'b' }, (x) => {
    x.start = '2027-02-03';
    x.days = [
      { day: '2027-02-03', notes: ['Neu'], meals: [{ slot: 'dinner', dish: 'topf' }] },
      { day: '2027-02-04', meals: [{ slot: 'lunch', dish: 'brei', cook: '2027-02-01' }] },
    ];
    x.shopping = ['2027-01-31'];
    x.extras = [];
  });
  const monday = planFor([next, old], '2027-02-01');
  assert.deepEqual(monday.notes.map((one) => one.note), ['Abends Kartoffeln für morgen kochen']);
  assert.deepEqual(monday.cooking.map((one) => [one.week, one.batch.dish.id]), [[next, 'brei']]);
  assert.ok(monday.meals.every((one) => one.week === old));
  const both = planFor([next, old], '2027-02-03');
  assert.deepEqual(both.notes.map((one) => one.note), ['Neu']);
  assert.deepEqual(both.meals.map((one) => [one.week, one.entry.slot]), [[next, 'dinner']]);
  assert.deepEqual(planFor([old, next], '2027-01-31').cooking.map((one) => one.batch.dish.id), ['topf']);
  assert.deepEqual(planFor([], '2027-02-01'), { notes: [], cooking: [], meals: [] });
});

test('a batch is a dish and its cooking day, over both people', () => {
  const w = week();
  const batch = batchOf(w.plan, entryAt(w.plan, '2027-02-02', 0));
  assert.equal(batch.cook, '2027-01-31');
  assert.deepEqual(batch.days, ['2027-02-01', '2027-02-02', '2027-02-03']);
  assert.equal(batch.portions, 6);
  const rows = recipeRows(w.plan, batch);
  assert.deepEqual(rows.map((r) => [r.name, r.total, r.per.a, r.per.b]), [
    ['Testkartoffel', { grams: 1800 }, { grams: 250 }, { grams: 350 }],
    ['Testschinken', { grams: 120, count: 6, unit: 'Scheibe' }, { grams: 40, count: 2, unit: 'Scheibe' }, null],
    // One says a spoon, the other grams: together in grams.
    ['Testgewürz', { grams: 9 }, { grams: 1, count: 0.5, unit: 'TL' }, { grams: 2 }],
  ]);
  const milk = recipeRows(w.plan, batchOf(w.plan, entryAt(w.plan, '2027-02-01', 0))).at(-1);
  assert.deepEqual(milk.total, { grams: 1000, count: 5, unit: 'Glas' });
  const other = week({}, (x) => { x.dishes[0].portions.b.items[1].unit = 'Tasse'; });
  assert.deepEqual(recipeRows(other.plan, batchOf(other.plan, entryAt(other.plan, '2027-02-01', 0))).at(-1).total, { grams: 1000 });
  assert.deepEqual(cookingOn(w.plan, '2027-01-31').map((b) => [b.dish.id, b.portions]), [['topf', 6]]);
  // Cooked and eaten the same day is no cooking ahead.
  assert.deepEqual(cookingOn(w.plan, '2027-02-01'), []);
  assert.equal(firstDay(w.plan), '2027-01-31');
});

test('the week of today, else the next, else the last', () => {
  const later = week({}, (x) => {
    x.start = '2027-02-08';
    x.days.forEach((d) => { d.day = d.day.replace(/0(\d)$/, (_, n) => String(Number(n) + 7).padStart(2, '0')); d.meals.forEach((m) => delete m.cook); });
    x.shopping = [];
    x.extras = [];
  });
  const both = [later, week()];
  const start = (found) => found?.plan.start;
  assert.equal(start(shownWeek(both, '2027-01-31')), '2027-02-01', 'cooking before it counts');
  assert.equal(start(shownWeek(both, '2027-02-09')), '2027-02-08');
  assert.equal(start(shownWeek(both, '2027-01-01')), '2027-02-01');
  assert.equal(start(shownWeek(both, '2027-03-01')), '2027-02-08');
  assert.equal(start(shownWeek(both, '2027-03-01', '2027-02-01')), '2027-02-01');
  assert.equal(weekForToday(both, '2027-03-01'), null);
  assert.equal(shownWeek([], '2027-03-01'), null);
});

test('the person is preset by name from an earlier week', () => {
  const earlier = { ...week(), me: 'b' };
  assert.equal(presetPerson([], plan()), null);
  assert.equal(presetPerson([earlier], plan((x) => { x.people = [{ id: 'y', name: 'ben' }, { id: 'z', name: 'Anna' }]; x.dishes.forEach((d) => { d.portions = { y: d.portions.b ?? d.portions.a }; }); })), 'y');
  assert.equal(presetPerson([], plan((x) => { x.people = [{ id: 'a', name: 'Anna' }]; x.dishes.forEach((d) => { delete d.portions.b; }); x.dishes.pop(); x.days[0].meals.pop(); })), 'a');
});

test('the same start replaces the week and keeps what was ticked; at most eight, never losing the new one', () => {
  const key = entryKey(entryAt(plan(), '2027-02-01', 0));
  const gone = entryKey(entryAt(plan(), '2027-02-01', 1));
  const before = week({ ticked: { 'x|y': true }, own: [{ id: 'o1', name: 'Kaffee', done: true }], skipped: { [key]: true, [gone]: true } });
  const [after] = addWeek([before], plan((x) => { x.days[0].meals[1].dish = 'brei'; }), 'b');
  assert.equal(after.me, 'b');
  assert.deepEqual(after.ticked, before.ticked);
  assert.deepEqual(after.own, before.own);
  assert.deepEqual(after.skipped, { [key]: true });
  let weeks = [];
  for (let i = 0; i < MAX_WEEKS + 1; i += 1) {
    const start = `2027-03-${String(i + 1).padStart(2, '0')}`;
    weeks = addWeek(weeks, { ...plan(), start }, 'a');
  }
  assert.equal(weeks.length, MAX_WEEKS);
  assert.equal(weeks[0].plan.start, '2027-03-02');
  weeks = addWeek(weeks, { ...plan(), start: '2027-01-04' }, 'a');
  assert.equal(weeks.length, MAX_WEEKS);
  assert.equal(weeks[0].plan.start, '2027-01-04');
});

test('what is stored is checked; what cannot be used is left out', () => {
  const stored = week({ ticked: { 'a|b': true, 'c|d': false } });
  const clean = cleanWeeks([stored, { plan: { app: 'x' }, me: 'a' }, { ...stored, me: 'z' }, null]);
  assert.equal(clean.length, 1);
  assert.deepEqual(clean[0].ticked, { 'a|b': true });
  assert.deepEqual(cleanWeeks(clean), clean);
  assert.deepEqual(cleanWeeks(undefined), []);
});

test('a day is done when every own meal is eaten or left out', () => {
  const w = week();
  const [entry] = entriesFor(w).filter((one) => one.day === '2027-02-02');
  assert.ok(!dayDone([], w, '2027-02-02'));
  assert.ok(dayDone([plannedMeal(w, entry, { now: NOW })], w, '2027-02-02'));
  assert.ok(dayDone([], { ...w, skipped: { [entryKey(entry)]: true } }, '2027-02-02'));
  assert.ok(!dayDone([], w, '2027-02-05'), 'nothing planned');
});
