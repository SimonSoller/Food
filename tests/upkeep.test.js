import assert from 'node:assert/strict';
import { test } from 'node:test';
import { imagesFor } from '../check.js';
import { backupDue, picturesText, removable, tidied } from '../upkeep.js';

const NOW = Date.parse('2027-01-20T12:00:00Z');
const DAY = 86_400_000;
const days = (n) => Array.from({ length: n }, (_, i) => ({ at: `2027-01-${String(i + 1).padStart(2, '0')}T12:00:00Z` }));

test('a backup is due after 7 days of entries and 14 days without one, unless snoozed', () => {
  assert.equal(backupDue(days(6), null, null, NOW), false);
  assert.equal(backupDue(days(7), null, null, NOW), true);
  assert.equal(backupDue(days(7), NOW - 13 * DAY, null, NOW), false);
  assert.equal(backupDue(days(7), NOW - 14 * DAY, null, NOW), true);
  assert.equal(backupDue(days(7), null, NOW - 6 * DAY, NOW), false);
  assert.equal(backupDue(days(7), null, NOW - 7 * DAY, NOW), true);
});

const record = (id, days, more = {}) => ({ id, at: NOW - days * DAY, images: ['AA'], ...more });
const after = (stored, owner = {}) => tidied(stored, owner, NOW);

test('the pictures of a meal stay, however old and whether checked; without a meal they go', () => {
  for (const state of ['waiting', 'estimated', 'checked']) {
    const old = record('p1', 400);
    assert.equal(after(old, { meal: { state } }), old, state);
  }
  assert.equal(after(record('p2', 0)), null);
});

test('a recording goes with the check or after 7 days, and only it where there are pictures', () => {
  const heard = (days, images) => record('p1', days, { images, audio: 'UklG' });
  const young = heard(6, ['AA']);
  assert.equal(after(young, { meal: { state: 'estimated' } }), young);
  for (const [days, state] of [[1, 'checked'], [7, 'estimated'], [7, 'waiting']]) {
    assert.deepEqual(after(heard(days, ['AA']), { meal: { state } }), record('p1', days), `${days} ${state}`);
    assert.equal(after(heard(days, []), { meal: { state } }), null);
  }
  assert.equal(after(heard(0, ['AA'])), null);
});

test('drafts and pictures still to be read are kept whole, but not beyond 7 days', () => {
  for (const [id, owner] of [['draft-today', {}], ['f1', { waiting: true }]]) {
    const young = record(id, 6, { audio: 'UklG' });
    assert.equal(after(young, owner), young);
    assert.equal(after(record(id, 7), owner), null);
  }
});

test('by hand, pictures are deleted except where they are still to be read or checked', () => {
  const meal = (id, days, more = {}) => ({ id, photo: `p-${id}`, at: new Date(NOW - days * DAY).toISOString(),
    state: 'checked', byHand: false, items: [{}], source: 'photo', ...more });
  const meals = [meal('old', 100), meal('new', 1), meal('due', 1, { state: 'estimated' }), meal('never', 9, { state: 'estimated' }),
    meal('waiting', 100, { state: 'waiting' }), meal('job', 100), meal('running', 100), meal('none', 100, { photo: null })];
  const state = { jobs: { job: {} }, checking: [{ id: 'running' }], ai: true, now: NOW };
  assert.deepEqual(removable(meals, state), ['p-old', 'p-new', 'p-never']);
  assert.deepEqual(removable(meals, { ...state, ai: false }), ['p-old', 'p-new', 'p-due', 'p-never']);
  assert.deepEqual(removable(meals, { ...state, before: NOW - 90 * DAY }), ['p-old']);
});

test('the check takes pictures for 7 days, although they are kept longer', () => {
  assert.deepEqual(imagesFor(record('p1', 6), NOW), ['AA']);
  assert.deepEqual(imagesFor(record('p1', 7), NOW), []);
  assert.deepEqual(imagesFor(null, NOW), []);
});

test('how many pictures and how large', () => {
  assert.equal(picturesText(0, 0), 'Keine Fotos');
  assert.equal(picturesText(1, 400_000), '1 Foto, etwa 300 KB');
  assert.equal(picturesText(128, 32_000_000), '128 Fotos, etwa 24 MB');
  assert.equal(picturesText(4000, 1_600_000_000), '4000 Fotos, etwa 1,2 GB');
});
