import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  addItems, addTerms, fridgeDay, fridgeItems, removeItem, sorted, splitTerms, toggleMustGo, withoutTerm,
} from '../fridge.js';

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

test('the list is for one day; what was taken out stays out; „muss weg“ can be taken back', () => {
  const items = addItems([{ name: 'Eier', mustGo: true }], ['eier', 'Feta', 'Lauch'], ['lauch']);
  assert.deepEqual(items, [{ name: 'Eier', mustGo: true }, { name: 'Feta' }]);
  assert.deepEqual(sorted(items), { fridge: ['Feta'], mustGo: ['Eier'] });
  assert.deepEqual(toggleMustGo(items, 'Eier'), [{ name: 'Eier' }, { name: 'Feta' }]);
  assert.deepEqual(toggleMustGo(items, 'Feta')[1], { name: 'Feta', mustGo: true });
  assert.deepEqual(removeItem(items, 'Eier'), [{ name: 'Feta' }]);
  const fridge = fridgeDay(items, NOW);
  assert.deepEqual(fridgeItems(fridge, NOW), items);
  assert.deepEqual(fridgeItems(fridge, new Date(2027, 0, 6, 0, 1)), []);
  assert.deepEqual(fridgeItems(null, NOW), []);
});
