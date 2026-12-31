import assert from 'node:assert/strict';
import { test } from 'node:test';
import { copyToOffer, entries, MAX_COPY_CHARS, withCopy } from '../copies.js';

const copy = (n, count, extra) => ({ day: `2027-01-0${n}`, at: n, count, text: '{}', ...extra });
const days = (copies) => copies.map((c) => c.day.slice(-1));

test('entries: meals, dishes, stock, weights and own foods', () => {
  assert.equal(entries({ meals: [1, 2], dishes: [1], prepared: [], profile: { weights: [1], foods: [1] } }), 5);
});

test('one a day, the last three days', () => {
  assert.deepEqual(days(withCopy([], copy(1, 5), null)), ['1']);
  assert.equal(withCopy([copy(1, 5)], copy(1, 9), null), null);
  assert.deepEqual(days(withCopy([copy(1, 5), copy(3, 5), copy(2, 5)], copy(4, 5), null)), ['4', '3', '2']);
});

test('nothing empty, much smaller or too large comes over good copies', () => {
  const good = [copy(1, 10), copy(2, 10)];
  assert.equal(withCopy(good, copy(3, 0), null), null);
  assert.equal(withCopy(good, copy(3, 4), null), null);
  assert.equal(withCopy(good, copy(3, 9, { text: 'x'.repeat(MAX_COPY_CHARS + 1) }), null), null);
  assert.deepEqual(days(withCopy(good, copy(3, 5), null)), ['3', '2', '1']);
  // Once declined, the old ones stand in the way of nothing.
  assert.deepEqual(days(withCopy(good.map((c) => ({ ...c, offered: true })), copy(3, 1), null)), ['3', '2', '1']);
});

test('what was there before everything was deleted goes, and is never offered', () => {
  assert.deepEqual(withCopy([copy(1, 10)], copy(3, 0), 2), []);
  assert.deepEqual(days(withCopy([copy(1, 10)], copy(3, 1), 2)), ['3']);
  assert.equal(copyToOffer([copy(1, 10)], 2), null);
});

test('the newest that was not offered before', () => {
  assert.equal(copyToOffer([copy(1, 5), copy(3, 5, { offered: true }), copy(2, 5)], null).day, '2027-01-02');
  assert.equal(copyToOffer([], null), null);
});
