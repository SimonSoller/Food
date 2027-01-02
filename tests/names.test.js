// The app shares its origin (<name>.github.io) with the sister app: caches, the database and localStorage keys
// must not collide with `workout-tracker…`, `restEndsAt` and `restTotal`, and none of the sister's may be touched.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import vm from 'node:vm';
import { ROOT } from '../scripts/stamp-sw.js';

const read = (file) => readFileSync(join(ROOT, file), 'utf8');
const sources = ['.', 'ui'].flatMap((dir) => readdirSync(join(ROOT, dir))
  .filter((name) => name.endsWith('.js'))
  .map((name) => (dir === '.' ? name : `${dir}/${name}`)));

const FOREIGN = ['workout-tracker', 'restEndsAt', 'restTotal'];
function own(name) {
  assert.ok(name === 'food' || name.startsWith('food-'), name);
  for (const foreign of FOREIGN) assert.ok(!name.startsWith(foreign), name);
}

test('storage is used only where this test looks', () => {
  const users = (pattern) => sources.filter((file) => pattern.test(read(file)));
  assert.deepEqual(users(/\b(localStorage|sessionStorage)\s*[.[]/), ['app.js', 'theme.js', 'ui/essen.js', 'ui/usual.js']);
  // ui/essen.js remembers which part of „Essen“ is shown, under one key.
  assert.deepEqual([...read('ui/essen.js').matchAll(/const KEY = '([^']+)'/g)].map((m) => m[1]), ['food-essen-part']);
  assert.doesNotMatch(read('ui/essen.js'), /sessionStorage|localStorage(\.\w+\((?!KEY)|\[)/);
  // ui/usual.js keeps what is hidden for today, under one key.
  assert.deepEqual([...read('ui/usual.js').matchAll(/const HIDDEN = '([^']+)'/g)].map((m) => m[1]), ['food-usual-hidden']);
  assert.doesNotMatch(read('ui/usual.js'), /sessionStorage|localStorage(\.\w+\((?!HIDDEN)|\[)/);
  // app.js keeps typed text over an update, for the session only.
  assert.deepEqual([...read('app.js').matchAll(/const DRAFTS = '([^']+)'/g)].map((m) => m[1]), ['food-drafts']);
  assert.doesNotMatch(read('app.js'), /localStorage|sessionStorage\.\w+\((?!DRAFTS)/);
  assert.deepEqual(users(/\bindexedDB\s*\./), ['db.js']);
  assert.deepEqual(users(/\bcaches\s*\./), ['sw.js']);
  assert.deepEqual(users(/\bdocument\.cookie\b/), []);
});

test('every localStorage key begins with food-', () => {
  const keys = [];
  const window = {};
  vm.runInNewContext(read('theme.js'), {
    window,
    localStorage: { getItem: (key) => { keys.push(key); return null; }, setItem: (key) => { keys.push(key); } },
    matchMedia: () => ({ matches: false, addEventListener() {} }),
    document: { documentElement: { dataset: {} }, querySelector: () => null },
  });
  for (const kind of ['look', 'color']) window.appearance.set(kind, window.appearance.get(kind));
  assert.ok(keys.length >= 4);
  keys.forEach(own);
});

test('the database is called food', async (t) => {
  const names = [];
  globalThis.indexedDB = {
    open(name) {
      names.push(name);
      const request = { error: new Error('no database in this test') };
      queueMicrotask(() => request.onerror());
      return request;
    },
  };
  t.after(() => { delete globalThis.indexedDB; });
  const db = await import('../db.js');
  await assert.rejects(db.getValue('x'));
  assert.deepEqual(names, ['food']);
});

/** sw.js in a sandbox with a fake CacheStorage holding `existing`. */
function serviceWorker(existing) {
  const listeners = {};
  const used = { opened: [], deleted: [] };
  const cache = { addAll: async () => {}, match: async () => 'cached' };
  vm.runInNewContext(read('sw.js'), {
    URL,
    Request: class { constructor(url) { this.url = url; } },
    self: { location: { origin: 'https://x.github.io' }, addEventListener: (type, fn) => { listeners[type] = fn; } },
    // No match() here: looking through all caches would fail.
    caches: {
      keys: async () => existing,
      open: async (name) => { used.opened.push(name); return cache; },
      delete: async (name) => { used.deleted.push(name); return true; },
    },
  });
  const dispatch = async (type, event = {}) => {
    let done;
    listeners[type]({ ...event, waitUntil: (p) => { done = p; }, respondWith: (p) => { done = p; } });
    return done;
  };
  return { used, dispatch };
}

test('the service worker touches only its own caches', async () => {
  const current = `food-${read('sw.js').match(/^const VERSION = '([^']*)';$/m)[1]}`;
  const foreign = ['workout-tracker-b819c2949ed3', 'workout-tracker-old', 'foodie', 'other'];
  const { used, dispatch } = serviceWorker([...foreign, 'food-old', current]);
  await dispatch('activate');
  assert.deepEqual(used.deleted, ['food-old']);
  await dispatch('install');
  await dispatch('fetch', { request: { method: 'GET', url: 'https://x.github.io/Food/app.js', mode: 'cors' } });
  assert.deepEqual(used.opened, [current, current]);
  used.opened.forEach(own);
});
