import test from 'node:test';
import assert from 'node:assert/strict';
import { DEFAULT_PROFILE, backupName, cleanProfile, makeBackup, readBackup } from '../backup.js';
import { readWeek } from '../week.js';
import { sampleWeek } from './week-sample.js';

process.env.TZ = 'Europe/Berlin';

const now = new Date('2027-01-05T00:30:00+01:00');
const item = () => ({ name: 'Testbrei', grams: 200, kcal100: 100, protein100: 10, carbs100: null, fat100: null, from: 'table' });
const meal = (extra = {}) => ({
  id: 'm1', at: '2027-01-04T07:40:00+01:00', source: 'text', input: 'Testbrei', name: 'Testbrei', portion: 1.5,
  items: [item()], assumption: 'Annahme', state: 'checked', byHand: true, favorite: true, photo: null,
  review: { before: { name: 'Alt', items: [item()], portion: 1 }, reason: 'mehr' }, ...extra,
});
const data = () => ({
  meals: [meal(), meal({ id: 'm2', source: 'hand', byHand: false, exact: true, state: 'waiting', items: [] })],
  dishes: [{ id: 'd1', name: 'Testtopf', minutes: 40, reheats: true, items: [item()], steps: ['Kochen.'], origin: 'idea', why: 'Passt.' }],
  prepared: [{ id: 'p1', dishId: 'd1', name: 'Testtopf', cookedAt: '2027-01-03', portions: 3, left: 1.5, items: [item()], potGrams: null, askedAt: '2027-01-04' }],
  profile: {
    goal: { kcal: 2000, protein: 100, direction: 'lose', auto: false },
    diet: 'vegetarian',
    body: { sex: 'x', born: 1953, height: 187, weight: 113.7, work: 'heavy', sport: 'two' }, likes: ['würzig'], dislikes: ['Testpilze'], intolerances: [], pantry: ['Öl'],
    dishes: { d1: { count: 4, last: '2027-01-02', rating: -1 } }, portions: { Testbrei: 30 },
    shares: { breakfast: 20, lunch: 40, dinner: 40 },
    weights: [{ day: '2026-12-30', kg: 114.2 }, { day: '2027-01-04', kg: 113.7 }],
    goalLog: [{ day: '2026-12-30', kcal: 1900, protein: 90 }, { day: '2027-01-04', kcal: null, protein: 90 }],
    foods: [
      { id: 'f1', name: 'Testriegel', kcal100: 400, protein100: 30, units: { Stück: 45, Packung: 180 } },
      { id: 'f2', name: 'Testbrot', units: { Scheibe: 60 } },
    ],
  },
});
const file = (change) => {
  const backup = makeBackup(data(), now);
  change?.(backup);
  return JSON.stringify(backup);
};
const errorsOf = (text) => readBackup(text).errors;

test('a backup comes back exactly as it was written', () => {
  const input = data();
  const backup = makeBackup(input, now);
  assert.deepEqual(input, data());
  assert.equal(backup.app, 'food');
  assert.equal(backup.version, 1);
  assert.equal(backup.createdAt, '2027-01-05T00:30:00+01:00');
  assert.deepEqual(readBackup(JSON.stringify(backup)), { data: data() });
  assert.equal(backupName(now), 'food-sicherung-2027-01-05.json');
});

test('photos, keys, jobs and unknown fields never get in or out', () => {
  const input = data();
  input.meals[0].photo = 'photo-1';
  input.meals[0].secret = 'GEHEIM';
  input.meals[0].items[0].secret = 'GEHEIM';
  input.profile.key = 'GEHEIM';
  input.profile.goal.weight = 'GEHEIM';
  Object.assign(input, { key: 'GEHEIM', jobs: ['GEHEIM'], counter: { day: 'GEHEIM' } });
  const written = JSON.stringify(makeBackup(input, now));
  assert.ok(!written.includes('GEHEIM') && !written.includes('photo-1'));

  const smuggled = file((b) => {
    b.key = 'GEHEIM';
    b.meals[0].photo = 'data';
    b.meals[0].key = 'GEHEIM';
    b.profile.apiKey = 'GEHEIM';
  });
  const read = readBackup(smuggled).data;
  assert.equal(read.meals[0].photo, null);
  assert.ok(!JSON.stringify(read).includes('GEHEIM'));
});

test('the assumption from before a check is kept, older files without it are read', () => {
  const input = data();
  input.meals[0].review.before.assumption = 'eine Schale';
  assert.equal(readBackup(JSON.stringify(makeBackup(input, now))).data.meals[0].review.before.assumption, 'eine Schale');
  assert.ok(!('assumption' in readBackup(file()).data.meals[0].review.before));
  assert.ok(errorsOf(file((b) => { b.meals[0].review.before.assumption = 5; })));
});

test('byHand is always kept', () => {
  const read = readBackup(file()).data;
  assert.deepEqual(read.meals.map((m) => m.byHand), [true, false]);
});

test('a waiting photo without words cannot be estimated any more', () => {
  const input = data();
  input.meals = [
    meal({ id: 'a', source: 'photo', input: '', state: 'waiting', photo: 'x', items: [] }),
    meal({ id: 'b', source: 'photo', input: 'mit Soße', state: 'waiting', photo: 'y', items: [] }),
  ];
  const [alone, described] = makeBackup(input, now).meals;
  assert.deepEqual([alone.state, alone.items, alone.photo], ['estimated', [], null]);
  assert.deepEqual([described.state, described.input, described.photo], ['waiting', 'mit Soße', null]);
});

test('foreign files and other versions are refused with a clear text', () => {
  for (const text of ['', 'kein json', '[]', 'null', '42', '{"app":"gym","version":1}', '['.repeat(100_000)]) {
    assert.equal(errorsOf(text).length, 1);
  }
  assert.match(errorsOf('{"app":"food","version":2}')[0], /neueren Version/);
  for (const version of ['1', 0, 1.5, null]) assert.match(errorsOf(JSON.stringify({ app: 'food', version }))[0], /unbekannt/);
  assert.equal(errorsOf('{"app":"food","version":1}').length, 4);
  assert.match(errorsOf('x'.repeat(50_000_001))[0], /zu groß/);
});

test('wrong types and numbers are refused, at most five errors', () => {
  const broken = [
    (b) => { b.meals = {}; },
    (b) => { b.meals[0] = null; },
    (b) => { b.meals[0].items = 'x'; },
    (b) => { b.meals[0].items[0] = []; },
    (b) => { b.meals[0].items[0].grams = -1; },
    (b) => { b.meals[0].items[0].grams = null; }, // what NaN turns into
    (b) => { b.meals[0].items[0].grams = '200'; },
    (b) => { b.meals[0].items[0].kcal100 = -5; },
    (b) => { b.meals[0].items[0].from = 'web'; },
    (b) => { b.meals[0].byHand = 'true'; },
    (b) => { delete b.meals[0].byHand; },
    (b) => { b.meals[0].at = '2027-02-30T10:00:00+01:00'; },
    (b) => { b.meals[0].at = 'gestern'; },
    (b) => { b.meals[0].portion = 1e9; },
    (b) => { b.meals[0].state = 'done'; },
    (b) => { b.meals[0].name = { toString: 1 }; },
    (b) => { b.meals[0].input = 'x'.repeat(5001); },
    (b) => { b.meals[0].items = Array(201).fill(item()); },
    (b) => { b.meals[0].review = 'x'; },
    (b) => { b.dishes[0].steps = [1]; },
    (b) => { b.prepared[0].cookedAt = '2027-13-01'; },
    (b) => { b.profile = []; },
    (b) => { delete b.profile; },
    (b) => { b.profile.goal.kcal = -1; },
    (b) => { b.profile.likes = 'x'; },
    (b) => { b.profile.shares.lunch = 101; },
  ];
  for (const change of broken) assert.ok(errorsOf(file(change))?.length >= 1, String(change));
  const many = errorsOf(file((b) => { b.meals = Array(1000).fill(5); }));
  assert.equal(many.length, 5);
  assert.ok(errorsOf(file((b) => { b.meals = Array(100_001).fill(0); })));
  const huge = errorsOf(`{"app":"food","version":1,"meals":[{"items":[{"grams":1e999}]}]}`);
  assert.ok(huge.length);
});

test('errors name the place, never the content', () => {
  const [error] = errorsOf(file((b) => { b.meals[0].items[0].name = 7; b.meals[0].input = 'GEHEIM'; }));
  assert.equal(error, 'Mahlzeit 1: „items[1].name“ ist ungültig.');
});

test('duplicate and reserved ids are refused', () => {
  assert.match(errorsOf(file((b) => { b.meals[1].id = 'm1'; }))[0], /doppelt/);
  assert.match(errorsOf(file((b) => { b.dishes.push(b.dishes[0]); }))[0], /doppelt/);
  for (const id of ['__proto__', 'constructor', 'prototype', '', 'x'.repeat(101), 5]) {
    assert.ok(errorsOf(file((b) => { b.meals[0].id = id; })), String(id));
  }
});

test('__proto__ keys change nothing', () => {
  const text = file().replace('"portions":{', '"portions":{"__proto__":5,"constructor":6,')
    .replace('"dishes":{', '"dishes":{"__proto__":{"count":1},')
    .replace('"app":"food",', '"app":"food","__proto__":{"polluted":true},')
    .replace('"byHand":true,', '"byHand":true,"__proto__":{"polluted":true},');
  const { data: read } = readBackup(text);
  assert.deepEqual(read, data());
  assert.equal(Object.getPrototypeOf(read.profile.portions), Object.prototype);
  assert.equal({}.polluted, undefined);
  assert.equal(read.meals[0].polluted, undefined);
});

test('a stored profile is completed and repaired', () => {
  assert.deepEqual(cleanProfile(undefined), DEFAULT_PROFILE);
  assert.deepEqual(cleanProfile('x'), DEFAULT_PROFILE);
  assert.notEqual(cleanProfile({}).goal, DEFAULT_PROFILE.goal);
  assert.notEqual(cleanProfile({}).likes, cleanProfile({}).likes);
  const profile = cleanProfile({
    goal: { kcal: -1, protein: NaN, direction: 'bulk' }, likes: ['a', 3, ' '], dislikes: 'x',
    dishes: { d1: { count: -2, rating: 9, last: 'x' }, d2: null }, portions: { a: 40, b: -1, c: 'x' }, shares: { lunch: 50 },
  });
  assert.deepEqual(profile.goal, DEFAULT_PROFILE.goal);
  assert.deepEqual(profile.likes, ['a']);
  assert.deepEqual(profile.dislikes, []);
  assert.equal(profile.dishes.d1.count, 0);
  assert.equal(profile.dishes.d1.rating, 0);
  assert.deepEqual(profile.portions, { a: 40 });
  assert.deepEqual(profile.shares, { breakfast: 25, lunch: 50, dinner: 40 });
  assert.deepEqual(DEFAULT_PROFILE.goal, { kcal: null, protein: null, direction: 'keep', auto: true });
});

test('writing never produces a file that cannot be read', () => {
  const input = data();
  input.meals[0].input = 'x'.repeat(9000);
  input.meals[0].items[0].grams = NaN;
  assert.ok(readBackup(JSON.stringify(makeBackup(input, now))).data);
});

test('a waiting voice meal without text is kept like a photo without text, and no recording gets in', () => {
  const input = data();
  input.meals = [
    meal({ id: 'a', source: 'voice', input: '', state: 'waiting', photo: 'x', items: [] }),
    meal({ id: 'b', source: 'voice', input: 'mit Soße', state: 'waiting', photo: 'y', items: [], audio: 'UklG' }),
  ];
  const written = makeBackup({ ...input, photos: [{ id: 'x', audio: 'UklG' }] }, now);
  assert.deepEqual(written.meals.map((m) => [m.state, m.source, m.photo]),
    [['estimated', 'voice', null], ['waiting', 'voice', null]]);
  assert.doesNotMatch(JSON.stringify(written), /UklG/);
});

test('cooked food keeps the mark that others ate from the pot; without it none appears', () => {
  const input = data();
  assert.equal(readBackup(file()).data.prepared[0].shared, undefined);
  input.prepared[0].shared = true;
  assert.equal(readBackup(JSON.stringify(makeBackup(input, now))).data.prepared[0].shared, true);
  assert.ok(errorsOf(file((b) => { b.prepared[0].shared = 'ja'; })));
});

test('amounts in units and own foods are checked like the rest; old files have neither', () => {
  const counted = file((b) => { Object.assign(b.meals[0].items[0], { count: 2, unit: 'Scheibe', from: 'mine' }); });
  assert.deepEqual(readBackup(counted).data.meals[0].items[0], { ...item(), from: 'mine', count: 2, unit: 'Scheibe' });
  assert.deepEqual(readBackup(file((b) => { delete b.profile.foods; })).data.profile.foods, []);
  for (const change of [
    (b) => { b.meals[0].items[0].count = 0; }, (b) => { b.meals[0].items[0].count = 101; },
    (b) => { b.meals[0].items[0].unit = 'Eimer'; }, (b) => { b.profile.foods[0].kcal100 = 901; },
    (b) => { b.profile.foods[0].units.Stück = 0; }, (b) => { b.profile.foods[0].units = 'x'; },
    (b) => { b.profile.foods[0].id = '__proto__'; }, (b) => { b.profile.foods = {}; },
  ]) assert.ok(errorsOf(file(change)));
  const stored = cleanProfile({ foods: [{ id: 'f1', name: ' ! ' }, { id: 'f2', name: 'Testbrot', kcal100: null, units: { Eimer: 3, TL: 5 }, key: 'x' }] });
  assert.deepEqual(stored.foods, [{ id: 'f2', name: 'Testbrot', units: { TL: 5 } }]);
});

const plannedMealOfWeek = meal({
  id: 'm3', source: 'planned', planned: { week: '2027-02-01', day: '2027-02-02', slot: 'lunch', n: 0 },
});
const storedWeek = () => ({
  plan: readWeek(JSON.stringify(sampleWeek())).data, me: 'b', ticked: { '2027-01-30|testmilch': true },
  own: [{ id: 'o1', name: 'Kaffee', done: false }], skipped: { '2027-02-01|lunch|1': true },
});

test('weeks and planned meals go into a backup and come back', () => {
  const input = { ...data(), weeks: [storedWeek()] };
  input.meals.push(plannedMealOfWeek);
  const result = readBackup(JSON.stringify(makeBackup(input, now)));
  assert.deepEqual(result.errors, undefined);
  assert.deepEqual(result.data.weeks, input.weeks);
  assert.deepEqual(result.data.meals[2].planned, plannedMealOfWeek.planned);
});

test('a backup without weeks is read as before, and none is written while there is none', () => {
  const backup = makeBackup({ ...data(), weeks: [] }, now);
  assert.equal('weeks' in backup, false);
  assert.equal('weeks' in readBackup(JSON.stringify(backup)).data, false);
});

test('a wrong week refuses the file', () => {
  const broken = makeBackup({ ...data(), weeks: [storedWeek()] }, now);
  broken.weeks[0].me = 'z';
  assert.ok(errorsOf(JSON.stringify(broken)).some((error) => error.startsWith('Wochenplan')));
  broken.weeks = [storedWeek(), storedWeek()];
  assert.deepEqual(errorsOf(JSON.stringify(broken)), ['Wochenplan: Eine Woche ist doppelt.']);
});
