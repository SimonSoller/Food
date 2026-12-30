// The pictures of meals stay for good; recordings do not. „Mehr“ says how many there are and deletes them. The meals,
// pictures and recordings here are invented.
import assert from 'node:assert/strict';
import { cutOff, EVENING, onBoth, seed, storedMeal, until } from './helpers.js';

const SHOTS = process.env.SHOTS;
const DAY = 86_400_000;
const NOW = Date.parse(EVENING);

const keys = (app) => app.db('getKeys', 'photos').then((ids) => ids.sort());
const record = (app, id) => app.db('getRecord', 'photos', id);
const meals = (app) => app.db('getAll', 'meals');
const profile = async (app) => (await app.db('getValue', 'profile')) ?? {};

const at = (days) => new Date(NOW - days * DAY).toISOString();
const meal = (id, days, more = {}) => storedMeal(id, `Essen ${id}`, [['Testzutat', 100, 100]],
  { at: at(days), source: 'photo', photo: `p-${id}`, state: 'checked', ...more });
const picture = (id, days, more = {}) => ({ id, at: NOW - days * DAY, images: ['aW1hZ2U='], ...more });
const put = async (app, records) => { for (const each of records) await app.db('putRecord', 'photos', each); };

// Counts every time all records of `photos` are asked for at once.
const watch = (app) => app.context.addInitScript(() => {
  window.__all = 0;
  const { getAll } = IDBObjectStore.prototype;
  IDBObjectStore.prototype.getAll = function all(range, ...rest) {
    if (this.name === 'photos' && !range) window.__all += 1;
    return getAll.call(this, range, ...rest);
  };
});

async function shot(app, name) {
  if (!SHOTS || !app.device.startsWith('iPhone')) return;
  await app.page.setViewportSize({ width: 390, height: 844 });
  for (const look of ['dark', 'light']) {
    await app.page.evaluate((value) => window.appearance.set('look', value), look);
    await app.settle();
    await app.page.screenshot({ path: `${SHOTS}/${name}-${look}.png` });
  }
  await app.page.evaluate(() => window.appearance.set('look', 'dark'));
}

async function fits(app) {
  const size = app.page.viewportSize();
  await app.page.setViewportSize({ width: 320, height: 640 });
  await app.page.evaluate(() => document.documentElement.style.setProperty('font-size', '150%'));
  assert.deepEqual(await cutOff(app.page), []);
  await app.page.evaluate(() => document.documentElement.style.removeProperty('font-size'));
  await app.page.setViewportSize(size);
}

onBoth('a restart keeps the pictures of old meals, takes out recordings, orphans and old drafts', { clock: EVENING },
  async (app) => {
    await watch(app);
    await put(app, [
      picture('p-old', 200), picture('p-heard', 1, { audio: 'UklG' }), picture('p-fresh', 1, { audio: 'UklG' }),
      picture('p-only', 8, { images: [], audio: 'UklG' }), picture('orphan', 0), picture('draft-today', 6),
      picture('draft-2026-12-01', 8),
    ]);
    await seed(app, [meal('old', 200), meal('heard', 1), meal('fresh', 1, { state: 'estimated', byHand: true }),
      meal('only', 8, { source: 'voice', state: 'estimated', byHand: true })]);
    await until(async () => (await keys(app)).length === 4, 'tidied');
    assert.deepEqual(await keys(app), ['draft-today', 'p-fresh', 'p-heard', 'p-old']);
    assert.deepEqual([(await record(app, 'p-heard')).audio, (await record(app, 'p-fresh')).audio], [undefined, 'UklG']);
    assert.deepEqual((await record(app, 'p-heard')).images, ['aW1hZ2U=']);
    await app.reload();
    assert.equal((await keys(app)).length, 4);
    await app.tab('Mehr');
    await app.page.getByRole('button', { name: /^Fotos 3 Fotos, etwa 1 KB/ }).waitFor();
    assert.equal(await app.page.evaluate(() => window.__all), 0);
  });

onBoth('„Fotos“ in „Mehr“ deletes old or all pictures; meals, checks to come and the pack card stay', { clock: EVENING },
  async (app) => {
    const { page } = app;
    const image = 'A'.repeat(200_000);
    const packed = meal('packed', 0);
    packed.items = [{ ...packed.items[0], name: 'Nordtal Skyr', from: 'label' }];
    await put(app, ['old', 'new', 'waiting', 'packed'].map((id) => picture(`p-${id}`, 0, { images: [image] })));
    const stored = [meal('old', 120), meal('new', 1), meal('waiting', 120, { state: 'waiting' }), packed];
    for (const each of stored) await app.db('putRecord', 'meals', each);
    await app.reload();
    await app.tab('Mehr');
    const row = page.getByRole('button', { name: /^Fotos/ });
    await page.getByRole('button', { name: /^Fotos 4 Fotos, etwa 600 KB/ }).waitFor();
    await row.scrollIntoViewIfNeeded();
    await page.getByText('Die Fotos gibt es nur auf diesem Gerät: Geht es verloren, sind sie weg.').waitFor();
    await shot(app, 'row');
    await fits(app);
    await row.click();
    const sheet = page.getByRole('dialog', { name: 'Fotos' });
    await shot(app, 'sheet');
    await fits(app);
    await sheet.getByRole('button', { name: 'Fotos älter als 3 Monate löschen' }).click();
    const sure = page.getByRole('dialog', { name: 'Alte Fotos löschen?' });
    await sure.getByText(/^1 Foto wird gelöscht\. Die Mahlzeiten und ihre Werte bleiben\./).waitFor();
    await shot(app, 'confirm');
    await app.settle();
    await sure.getByRole('button', { name: 'Löschen' }).click();
    await until(async () => (await keys(app)).length === 3, 'old ones gone');
    await page.getByRole('button', { name: /^Fotos 3 Fotos/ }).waitFor();
    await app.settle();
    await row.click();
    await sheet.getByRole('button', { name: 'Alle Fotos löschen' }).click();
    await app.settle();
    await page.getByRole('dialog', { name: 'Alle Fotos löschen?' }).getByRole('button', { name: 'Löschen' }).click();
    await until(async () => (await keys(app)).length === 1, 'the waiting one stays');
    assert.deepEqual(await keys(app), ['p-waiting']);
    assert.deepEqual((await meals(app)).map((each) => each.photo).sort(), ['p-new', 'p-old', 'p-packed', 'p-waiting']);

    // The pack is offered without its picture.
    await app.tab('Heute');
    await app.button('Merken').click();
    await until(async () => (await profile(app)).foods?.length === 1, 'remembered');
    // The toast with its buttons lies over the row and takes its taps until it goes.
    await app.meal('Essen packed').click({ timeout: 15_000 });
    await app.heading('Essen packed').waitFor();
    assert.equal(await page.locator('.pictures img').count(), 0);
  });

onBoth('many records start quickly and are each read once', { clock: EVENING }, async (app) => {
  await watch(app);
  const count = 600;
  await app.page.evaluate(async ([n, now]) => {
    const db = await import(new URL('db.js', location.href).href);
    await Promise.all(Array.from({ length: n }, (_, i) => Promise.all([
      db.putRecord('photos', { id: `p-m${i}`, at: now, images: ['A'.repeat(20_000)] }),
      db.putRecord('meals', {
        id: `m${i}`, at: '2026-06-01T12:00:00+02:00', source: 'photo', input: '', name: `Essen ${i}`, portion: 1,
        items: [], assumption: '', state: 'checked', byHand: false, favorite: false, photo: `p-m${i}`,
      }),
    ])));
  }, [count, NOW]);
  const open = async () => {
    const began = Date.now();
    await app.reload();
    return Date.now() - began;
  };
  assert.ok(await open() < 5000);
  await until(async () => Object.keys(await app.db('getValue', 'photoSizes') ?? {}).length === count, 'noted');
  assert.ok(await open() < 5000);
  await app.tab('Mehr');
  await app.page.getByRole('button', { name: /^Fotos 600 Fotos, etwa 9 MB/ }).waitFor();
  assert.equal(await app.page.evaluate(() => window.__all), 0);
});

onBoth('a full storage: the error is said, and nothing seems collected that is not', async (app) => {
  const { page } = app;
  await app.context.addInitScript(() => {
    const { put } = IDBObjectStore.prototype;
    IDBObjectStore.prototype.put = function full(...args) {
      if (this.name === 'photos') throw new DOMException('invented', 'QuotaExceededError');
      return put.apply(this, args);
    };
  });
  await app.reload();
  const data = await page.evaluate(() => document.createElement('canvas').toDataURL('image/jpeg').split(',')[1]);
  const chooser = page.waitForEvent('filechooser');
  await app.button('Foto').click();
  await (await chooser).setFiles({ name: 'p.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(data, 'base64') });
  await page.getByText('Das ließ sich nicht speichern. Ist der Speicher voll?').waitFor();
  await page.getByText(/^Speichern fehlgeschlagen/).waitFor();
  assert.equal(await page.locator('.composer .shot').count(), 0);
  // Entering still works, with the text alone.
  await app.enter('100 g Banane');
  await until(async () => (await meals(app)).length === 1, 'entered');
  // The browser reports the refused write itself.
  app.errors.length = 0;
});
