// Nothing is asked twice after closing the app, and a late answer never brings back or overwrites anything.
import assert from 'node:assert/strict';
import { mealAnswer, onBoth } from './helpers.js';

const QUARK = mealAnswer('Quark mit Banane', [['Magerquark', 250, 67, 12]]);
const NOON = '2027-01-05T12:00:00+01:00';
const counted = async (app) => (await app.db('getValue', 'counter')).flashLite;
const stored = async (app) => (await app.db('getAll', 'meals'));

onBoth('closing while a request runs leads to no second request before a minute is over', { ai: true, clock: NOON }, async (app) => {
  const { google, page } = app;
  google.answers = [{ after: new Promise(() => {}) }, QUARK];
  await app.enter('Quark und Banane');
  await app.meal('Quark und Banane').getByText('wird geschätzt …').waitFor();
  await page.waitForFunction(() => true);
  while (!google.requests.length) await app.settle();
  await app.reload();
  await app.meal('Quark und Banane').waitFor();
  await page.clock.fastForward('00:30');
  assert.equal(google.requests.length, 1);
  assert.equal(await counted(app), 1);
  await page.clock.fastForward('00:31');
  await app.meal('Quark mit Banane').waitFor();
  assert.equal(google.requests.length, 2);
  assert.equal(await counted(app), 2);
});

onBoth('what was filled in by hand meanwhile stays', { ai: true }, async (app) => {
  const { google, page } = app;
  const gate = google.gate();
  google.answers = [{ after: gate.after, value: QUARK }];
  await app.enter('Quark und Banane');
  await app.meal('Quark und Banane').click();
  await app.settle();
  await page.getByRole('textbox', { name: 'Name' }).fill('Mein Frühstück');
  await app.button('Heute').first().click();
  await app.settle();
  await app.meal('Mein Frühstück').click();
  await app.settle();
  // Still waiting: no amounts yet, but it can be filled in.
  while (!google.requests.length) await app.settle();
  await app.context.setOffline(true);
  await app.button('Von Hand eintragen').click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('textbox', { name: 'Lebensmittel' }).fill('Haferflocken');
  await sheet.getByRole('textbox', { name: 'Menge' }).fill('50');
  await sheet.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
  await app.context.setOffline(false);
  gate.open();
  await app.settle();
  const [meal] = await stored(app);
  assert.deepEqual(meal.items.map((item) => item.name), ['Haferflocken']);
  assert.equal(meal.name, 'Mein Frühstück');
});

onBoth('a meal deleted while it is estimated stays deleted, and can be brought back', { ai: true }, async (app) => {
  const { google } = app;
  const gate = google.gate();
  google.answers = [{ after: gate.after, value: QUARK }];
  await app.enter('Quark und Banane');
  await app.meal('Quark und Banane').click();
  await app.settle();
  while (!google.requests.length) await app.settle();
  await app.button('Löschen').click();
  await app.heading('Heute').waitFor();
  gate.open();
  await app.settle();
  assert.deepEqual(await stored(app), []);
  assert.equal(await app.page.locator('.meal-row').count(), 0);
  await app.button('Rückgängig').click();
  await app.meal('Quark und Banane').waitFor();
});

onBoth('switching the AI off drops what is under way', { ai: true }, async (app) => {
  const { google } = app;
  const gate = google.gate();
  google.answers = [{ after: gate.after, value: QUARK }];
  await app.enter('Quark und Banane');
  while (!google.requests.length) await app.settle();
  await app.tab('Einstellungen');
  await app.page.getByRole('switch', { name: 'Schätzen mit KI' }).click();
  gate.open();
  await app.tab('Heute');
  await app.meal('Quark und Banane').getByText('Werte fehlen').waitFor();
  await app.settle();
  const [meal] = await stored(app);
  assert.deepEqual([meal.state, meal.items], ['estimated', []]);
  assert.deepEqual(await app.db('getValue', 'estimates'), {});
});
