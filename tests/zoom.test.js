// The arithmetic of the photo viewer: what is under the fingers stays there, and the edges hold.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { clampView, FITTED, fitSize, MAX_SCALE, zoomView } from '../ui/zoom.js';

const stage = { width: 400, height: 600 };
const fitted = fitSize({ width: 768, height: 1024 }, stage);
// Where a point of the picture, measured from its middle when fitted, appears.
const shown = (view, point) => ({ x: view.x + point.x * view.scale, y: view.y + point.y * view.scale });
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} is not ${b}`);

test('the whole picture fits the stage, small ones too', () => {
  assert.deepEqual(fitSize({ width: 1024, height: 768 }, stage), { width: 400, height: 300 });
  assert.deepEqual(fitSize({ width: 30, height: 90 }, stage), { width: 200, height: 600 });
});

test('the point under the fingers stays under them, also while they move', () => {
  const start = zoomView(FITTED, 2, { x: 50, y: -40 }, { x: 50, y: -40 }, fitted, stage);
  assert.deepEqual(shown(start, { x: 50, y: -40 }), { x: 50, y: -40 });
  const under = { x: (20 - start.x) / start.scale, y: (10 - start.y) / start.scale };
  const moved = zoomView(start, 1.5, { x: 20, y: 10 }, { x: 35, y: 4 }, fitted, stage);
  near(shown(moved, under).x, 35);
  near(shown(moved, under).y, 4);
});

test('the scale stays between fitted and the largest', () => {
  const corner = { x: 100, y: 100 };
  assert.equal(zoomView(FITTED, 100, corner, corner, fitted, stage).scale, MAX_SCALE);
  assert.deepEqual(zoomView({ scale: 3, x: 120, y: -90 }, 0.01, corner, corner, fitted, stage), FITTED);
});

test('no edge comes further in than it has to', () => {
  const out = clampView({ scale: 2, x: 9999, y: -9999 }, fitted, stage);
  near(out.x, (fitted.width * 2 - stage.width) / 2);
  near(out.y, -(fitted.height * 2 - stage.height) / 2);
  // Narrower than the stage even when enlarged: it stays in the middle.
  const slim = fitSize({ width: 100, height: 600 }, stage);
  assert.equal(clampView({ scale: 2, x: 80, y: 0 }, slim, stage).x, 0);
});
