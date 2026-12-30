import assert from 'node:assert/strict';
import { test } from 'node:test';
import { backupDue, stalePhotos } from '../upkeep.js';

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

test('pictures go without a meal, after the check and after 7 days', () => {
  const meals = [{ photo: 'kept', state: 'estimated' }, { photo: 'checked', state: 'checked' }, { photo: 'old', state: 'waiting' }];
  const photos = [['kept', 1], ['checked', 1], ['old', 7], ['orphan', 0]].map(([id, age]) => ({ id, at: NOW - age * DAY }));
  assert.deepEqual(stalePhotos(photos, meals, NOW), ['checked', 'old', 'orphan']);
});

test('pictures still to be read are kept, but not beyond 7 days', () => {
  const photos = [{ id: 'f1', at: NOW - DAY }, { id: 'f2', at: NOW - 7 * DAY }];
  assert.deepEqual(stalePhotos(photos, [], NOW, ['f1', 'f2']), ['f2']);
});

test('a recording is kept and removed like a picture', () => {
  const meals = [{ photo: 'p1', state: 'estimated' }, { photo: null, state: 'estimated' }];
  const stored = [{ id: 'p1', at: NOW - DAY, images: [], audio: 'UklG' }, { id: 'p2', at: NOW - DAY, images: [], audio: 'UklG' },
    { id: 'p3', at: NOW - 7 * DAY, images: [], audio: 'UklG' }];
  assert.deepEqual(stalePhotos(stored, meals, NOW, ['p3']), ['p2', 'p3']);
});
