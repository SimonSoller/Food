import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addItems, addTerms, fridgeAge, fridgeDay, fridgeItems, KEEP_DAYS, photographed, putBack, removeItem, sorted, splitTerms,
  toggleMustGo, useUp, withoutTerm,
} from '../fridge.js';
import { inFridge } from '../suggest.js';

const NOW = new Date(2027, 0, 5, 18, 0);

test('typed words are split at commas, lines and „und“', () => {
  assert.deepEqual(splitTerms(' Eier, Feta und  rote Paprika\nMundharmonika;Rundkornreis, '),
    ['Eier', 'Feta', 'rote Paprika', 'Mundharmonika', 'Rundkornreis']);
  assert.deepEqual(splitTerms(' , und Feta'), ['Feta']);
  assert.deepEqual(splitTerms(''), []);
});

test('each word once, whatever its case or umlaut spelling', () => {
  assert.deepEqual(addTerms(['Öl'], ['öl', 'Oel', 'Reis', 'reis']), ['Öl', 'Reis']);
  assert.deepEqual(withoutTerm(['Öl', 'Reis'], 'öl'), ['Reis']);
});

test('what was taken out stays out; „muss weg“ can be taken back', () => {
  const items = addItems([{ name: 'Eier', mustGo: true }], ['eier', 'Feta', 'Lauch'], ['lauch']);
  assert.deepEqual(items, [{ name: 'Eier', mustGo: true }, { name: 'Feta' }]);
  assert.deepEqual(sorted(items), { fridge: ['Feta'], mustGo: ['Eier'] });
  assert.deepEqual(toggleMustGo(items, 'Eier'), [{ name: 'Eier' }, { name: 'Feta' }]);
  assert.deepEqual(toggleMustGo(items, 'Feta')[1], { name: 'Feta', mustGo: true });
  assert.deepEqual(removeItem(items, 'Eier'), [{ name: 'Feta' }]);
  const fridge = fridgeDay(items, NOW);
});

const day = (n) => `2027-01-0${n}`;
const names = (items) => items.map((item) => item.name);

test('a thing stays four days from the day it came; the record of version 11 is read', () => {
  assert.equal(KEEP_DAYS, 4);
  const fridge = fridgeDay([{ name: 'Lauch', added: day(2) }, { name: 'Eier', added: day(1) }, { name: 'Feta' }], NOW);
  assert.deepEqual(fridge.day, day(5));
  assert.deepEqual(fridgeItems(fridge, NOW), [{ name: 'Lauch', added: day(2) }, { name: 'Feta', added: day(5) }]);
  assert.deepEqual(names(fridgeItems(fridge, new Date(2027, 0, 8, 23))), ['Feta']);
  assert.deepEqual(fridgeItems(fridge, new Date(2027, 0, 9, 0, 1)), []);
  assert.deepEqual(fridgeItems(null, NOW), []);
  // Version 11: no days on the items, the record's counts.
  const old = { day: day(4), items: [{ name: 'Eier', mustGo: true }] };
  assert.deepEqual(fridgeItems(old, NOW), [{ name: 'Eier', mustGo: true, added: day(4) }]);
});

test('the age of a list is that of its newest thing; naming a thing again renews it', () => {
  assert.equal(fridgeAge([], NOW), 0);
  assert.equal(fridgeAge([{ name: 'a', added: day(2) }, { name: 'b', added: day(4) }], NOW), 1);
  const items = addItems([{ name: 'Eier', mustGo: true, added: day(3) }], ['eier']);
  assert.deepEqual(fridgeDay(items, NOW).items, [{ name: 'Eier', mustGo: true, added: day(5) }]);
});

test('a photo replaces what is there from earlier days, not today’s nor the marks of what is seen again', () => {
  const items = [
    { name: 'Lauch', added: day(3) }, { name: 'Eier', mustGo: true, added: day(4) }, { name: 'Butter', added: day(5) },
  ];
  const next = fridgeDay(photographed(items, ['eier', 'Feta', 'Lauchsalat'], ['Feta'], NOW), NOW).items;
  assert.deepEqual(next, [
    { name: 'Eier', mustGo: true, added: day(5) }, { name: 'Butter', added: day(5) },
    { name: 'Lauchsalat', added: day(5) },
  ]);
});

test('cooking takes the fresh things, keeps what is rarely used up, and can be taken back', () => {
  const items = ['Paprika', 'Eier', 'Milch', 'Feta', 'Butter', 'Senf', 'Zwiebeln', 'Tomaten', 'Lachs', 'Spinat']
    .map((name) => ({ name }));
  const cooked = ['Paprika, rot', 'Ei, roh', 'Milch 1,5 %', 'Feta', 'Butter', 'Zwiebel', 'Tomaten, Dose', 'Lachs, roh']
    .map((name) => ({ name }));
  const uses = (item, name) => inFridge(item, [name]);
  const { items: left, gone } = useUp(items, cooked, uses);
  assert.deepEqual(names(gone), ['Paprika', 'Lachs']);
  assert.ok(!names(left).includes('Lachs'));
  assert.deepEqual(names(putBack(left, gone)).sort(), names(items).sort());
  assert.equal(putBack([{ name: 'lachs' }], gone).length, 2);
});
