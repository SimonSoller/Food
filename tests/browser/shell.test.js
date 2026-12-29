// The frame of the app: tabs, back, the look, offline use, updates and the database.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { onBoth, ROOT, TABS } from './helpers.js';

const current = (app) => app.page.locator('#tabs [aria-current="page"]').allTextContents();

onBoth('each of the four tabs shows its heading and is marked', async (app) => {
  await app.heading('Heute').waitFor();
  assert.deepEqual(await current(app), ['Heute']);
  for (const name of [...TABS].reverse()) {
    await app.tab(name);
    assert.deepEqual(await current(app), [name]);
    assert.equal(await app.page.getByRole('heading', { level: 1 }).count(), 1);
  }
});

onBoth('tabs add nothing to the history, so back leaves the app', async (app) => {
  const before = `${app.server.url}version.js`; // any page the app was opened from
  await app.page.goto(before);
  await app.load();
  const length = () => app.page.evaluate(() => history.length);
  const entries = await length();
  for (const name of TABS) await app.tab(name);
  assert.equal(await length(), entries);
  await app.page.goBack();
  assert.equal(app.page.url(), before);
});

onBoth('the chosen look and colour survive a reload and apply before the app runs', async (app) => {
  const look = () => app.page.evaluate(() => ({ ...document.documentElement.dataset }));
  assert.deepEqual(await look(), { look: 'dark', color: 'sky' });
  await app.tab('Einstellungen');
  await app.page.getByRole('radio', { name: 'Hell', exact: true }).click();
  await app.page.getByRole('radio', { name: 'Violett' }).click();
  assert.deepEqual(await look(), { look: 'light', color: 'violet' });
  await app.reload();
  assert.deepEqual(await look(), { look: 'light', color: 'violet' });
  // Without the app: theme.js alone, ahead of the stylesheet, so there is no flash of the dark look.
  app.server.overrides.set('app.js', '');
  await app.page.reload();
  assert.deepEqual(await look(), { look: 'light', color: 'violet' });
  assert.equal(await app.page.evaluate(() => getComputedStyle(document.body).backgroundColor), 'rgb(242, 242, 247)');
  assert.ok(await app.page.evaluate(() => !!(document.querySelector('script[src="theme.js"]')
    .compareDocumentPosition(document.querySelector('link[rel="stylesheet"]')) & Node.DOCUMENT_POSITION_FOLLOWING)));
});

onBoth('no label of the tab bar is cut at 320 px', async (app) => {
  await app.page.setViewportSize({ width: 320, height: 568 });
  for (const name of TABS) {
    await app.tab(name);
    const spare = await app.page.locator('#tabs button').evaluateAll((buttons) => buttons.map((button) => {
      const range = document.createRange();
      range.selectNodeContents(button.lastChild);
      return button.getBoundingClientRect().width - range.getBoundingClientRect().width;
    }));
    assert.ok(spare.every((px) => px >= 0), `${name}: ${spare}`);
  }
});

onBoth('after one visit the app works without a connection', { serviceWorker: true }, async (app) => {
  app.server.down = true;
  await app.context.setOffline(true);
  await app.reload();
  for (const name of TABS) await app.tab(name);
});

onBoth('a new version is offered in the settings and installs', { serviceWorker: true }, async (app) => {
  const { page, server } = app;
  const offer = page.getByRole('button', { name: 'Update installieren' });
  const version = async () => Number((await page.getByText(/^Version \d+$/).textContent()).split(' ')[1]);
  await app.tab('Einstellungen');
  const old = await version();
  assert.equal(await offer.count(), 0);

  // The next release: another service worker file and a raised version number.
  const source = (file) => readFileSync(join(ROOT, file), 'utf8');
  server.overrides.set('sw.js', `${source('sw.js').replace(/(const VERSION = ')[^']*(';)/, '$1next$2')}\n// next\n`);
  server.overrides.set('version.js', source('version.js').replace(/BUILD = \d+/, `BUILD = ${old + 1}`));
  await app.reload();
  await app.tab('Einstellungen');
  await offer.waitFor();
  assert.equal(await version(), old, 'the old version stays until asked');
  const loaded = page.waitForEvent('load');
  await offer.click();
  await loaded;
  await app.ready();
  await app.tab('Einstellungen');
  assert.equal(await version(), old + 1);
  assert.equal(await offer.count(), 0);
  assert.deepEqual(await page.evaluate(() => caches.keys()), ['food-next']);
});

onBoth('the database food has its stores and keeps records', async (app) => {
  const found = await app.page.evaluate(async () => {
    const db = await import(new URL('db.js', location.href).href);
    const record = { id: 'm1', name: 'Test' };
    await Promise.all([db.putRecord('meals', record), db.putValue('key', 7)]);
    record.name = 'changed later';
    const kept = [await db.getAll('meals'), await db.getValue('key'), await db.getValue('none')];
    await db.deleteRecord('meals', 'm1');
    const open = indexedDB.open('food');
    const stores = await new Promise((done) => { open.onsuccess = () => done([...open.result.objectStoreNames]); });
    open.result.close();
    return { kept, after: await db.getAll('meals'), stores };
  });
  assert.deepEqual(found, {
    kept: [[{ id: 'm1', name: 'Test' }], 7, null], after: [], stores: ['dishes', 'kv', 'meals', 'photos', 'prepared'],
  });
});
