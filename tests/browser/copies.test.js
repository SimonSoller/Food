// The daily copy on the device, and fridge and cooking: what is offered when the data is gone.
import assert from 'node:assert/strict';
import { onBoth, storedMeal, until } from './helpers.js';

const NOON = '2027-01-05T12:00:00+01:00';
const copies = (app) => app.db('getCopies');
const dialog = (app) => app.page.getByRole('dialog', { name: 'Daten wiederherstellen?' });
const wipeData = (app) => app.db('replaceAll', { meals: [], dishes: [], prepared: [], photos: [] }, { profile: null });

async function withCopy(app) {
  await app.db('putRecord', 'meals', storedMeal('m1', 'Zauberbrei', [['Zauberbrei', 200, 100]]));
  await app.reload();
  await app.page.clock.fastForward(5000);
  await until(async () => (await copies(app)).length === 1, 'the copy');
}

onBoth('a copy is kept once a day, without the key; empty data is offered it once and gets it back',
  { ai: true, clock: NOON }, async (app) => {
    await withCopy(app);
    const [copy] = await copies(app);
    assert.equal(copy.count, 1);
    assert.ok(!copy.text.includes('invented-test-key'));
    await wipeData(app);
    await app.reload();
    await dialog(app).getByRole('button', { name: 'Wiederherstellen' }).click();
    await app.meal('Zauberbrei').waitFor();
    assert.equal((await app.db('getAll', 'meals')).length, 1);
    assert.equal((await copies(app)).length, 1);
  });

onBoth('declined, it is not offered again', { clock: NOON }, async (app) => {
  await withCopy(app);
  await wipeData(app);
  await app.reload();
  await dialog(app).getByRole('button', { name: 'Nein' }).click();
  await app.reload();
  await app.page.clock.fastForward(5000);
  await app.settle();
  assert.equal(await dialog(app).count(), 0);
  assert.equal((await copies(app)).length, 1);
});

onBoth('„Alles löschen“ takes the copies along', { clock: NOON }, async (app) => {
  await withCopy(app);
  await app.tab('Mehr');
  await app.button('Alles löschen').click();
  const confirm = app.page.getByRole('dialog').getByRole('button', { name: 'Alles löschen' });
  await confirm.click();
  await app.page.getByText('Alles gelöscht').waitFor();
  await until(async () => (await copies(app)).length === 0, 'no copies');
  await app.reload();
  await app.settle();
  assert.equal(await dialog(app).count(), 0);
});

onBoth('cooking takes the fresh things off the list, „Rückgängig“ brings them back', { clock: NOON }, async (app) => {
  const { page } = app;
  await app.db('putValue', 'intro', 'done');
  await app.reload();
  await app.tab('Essen');
  await page.getByRole('textbox', { name: 'Was ist da?' }).fill('Eier, Spinat, Kartoffeln, Lachs, Brokkoli');
  await app.button('Dazu').click();
  await page.locator('.suggestion').filter({ hasText: 'Lachs mit Kartoffeln' }).locator('.suggestion-open').click();
  await app.settle();
  await app.button('Koche ich').click();
  await app.settle();
  await app.button('Gegessen').click();
  await until(async () => (await app.db('getValue', 'fridge')).items.length === 3, 'used up');
  await app.button('Rückgängig').click();
  await until(async () => (await app.db('getValue', 'fridge')).items.length === 5, 'back');
});
