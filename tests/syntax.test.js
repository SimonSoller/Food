// Safari 15.4, the oldest the app runs on, cannot parse a lookbehind: the whole module would fail to load.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

test('no app file holds a regex lookbehind', () => {
  const root = new URL('../', import.meta.url);
  const files = ['', 'ui/'].flatMap((dir) => readdirSync(new URL(dir || '.', root))
    .filter((name) => name.endsWith('.js'))
    .map((name) => dir + name));
  assert.ok(files.includes('foods.js') && files.includes('ui/dom.js'));
  assert.deepEqual(files.filter((file) => /\(\?<[=!]/.test(readFileSync(new URL(file, root), 'utf8'))), []);
});
