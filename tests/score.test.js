import { test } from 'node:test';
import assert from 'node:assert/strict';
import { score } from '../scripts/score.js';

const item = (name, grams, kcal100 = 100, protein100 = 10, carbs100 = 5, fat100 = 2) =>
  ({ name, grams, kcal100, protein100, carbs100, fat100 });
const reference = {
  kcal: 400, protein: 40,
  parts: [{ match: 'testbrot', grams: 100 }, { match: 'zauberbrei|brei', grams: 200 }, { match: 'mondkäse', grams: 50 }],
  label: [{ match: 'testbrot', kcal100: 250, protein100: 9, carbs100: 40, fat100: 3 }],
};

test('deviations, parts found and pack values', () => {
  const got = score([item('Testbrot', 120, 250, 9, 40, 4), item('ZAUBERBREI', 100)], reference);
  assert.equal(got.kcal, 400);
  assert.equal(got.kcalOff, 0);
  assert.ok(Math.abs(got.proteinOff - (20.8 - 40) / 40) < 1e-9);
  assert.deepEqual([got.found, got.parts, got.extra, got.oil, got.labels, got.labelsOf], [2, 3, 0, false, 3, 4]);
  assert.ok(Math.abs(got.gramsOff - 0.35) < 1e-9);
});

test('each part and item once; water and spices are nothing extra, oil is told apart', () => {
  const got = score([
    item('Testbrot', 100), item('Testbrot', 100), item('Wasser', 300, 0), item('Salz', 1, 0), item('Gewürze', 1),
    item('Olivenöl', 5), item('Wolkenpudding', 40), item('Wassermelone', 40),
  ], reference);
  assert.deepEqual([got.found, got.extra, got.oil, got.labels], [1, 2, true, 0]);
});

test('nothing found', () => {
  const got = score([], { ...reference, label: undefined });
  assert.deepEqual([got.kcalOff, got.found, got.gramsOff, got.labelsOf], [-1, 0, null, 0]);
});
