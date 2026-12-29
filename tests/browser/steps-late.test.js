// Asking for steps while something else is under way, and answers that come late.
import assert from 'node:assert/strict';
import { mealAnswer, onBoth } from './helpers.js';

const NOON = '2027-01-05T12:00:00+01:00';
const STEPS = { steps: ['Alles anbraten.', 'Köcheln lassen.'] };
const rice = { name: 'Reis, roh', grams: 60, kcal100: 350, protein100: 7, carbs100: 78, fat100: 1, from: 'table' };
const dish = { id: 'd-test', name: 'Testpfanne', minutes: 0, reheats: false, items: [rice], steps: [], origin: 'own' };

const stored = async (app) => (await app.db('getAll', 'dishes'))[0];

async function addDish(app) {
  await app.db('putRecord', 'dishes', dish);
  await app.reload();
}

/** From anywhere to the cooking view of the stored dish. */
async function toCooking(app) {
  await app.tab('Einstellungen');
  await app.button('Meine Gerichte').click();
  await app.settle();
  await app.page.getByRole('button', { name: /^Testpfanne/ }).click();
  await app.settle();
  await app.button('Koche ich').click();
  await app.settle();
}

async function openCooking(app) {
  await addDish(app);
  await toCooking(app);
}

onBoth('one request at a time, and a late answer does not land on a changed dish', { ai: true }, async (app) => {
  const { google, page } = app;
  const gate = google.gate();
  google.answers = [{ after: gate.after, value: mealAnswer('Apfel', [['Apfel', 150, 52, 0]]) }, STEPS];
  await addDish(app); // the reload comes first: it would cut off the request under way
  await app.enter('ein Apfel');
  while (!google.requests.length) await app.settle();
  await toCooking(app);
  await app.button('Schritte vorschlagen').click();
  await page.getByText('Schritte werden vorgeschlagen …').waitFor();
  assert.equal(google.requests.length, 1);
  gate.open();
  await page.getByText('Köcheln lassen.').waitFor();
  assert.equal(google.requests.length, 2);
});

onBoth('a dish changed or deleted meanwhile takes no steps', { ai: true }, async (app) => {
  const { google, page } = app;
  const first = google.gate();
  const second = google.gate();
  google.answers = [{ after: first.after, value: STEPS }, { after: second.after, value: STEPS }];
  await openCooking(app);
  await app.button('Schritte vorschlagen').click();
  while (!google.requests.length) await app.settle();
  await page.getByRole('button', { name: 'Zurück', exact: true }).click();
  await app.settle();
  await page.getByRole('textbox', { name: 'Reis, roh, Gramm' }).fill('80');
  first.open();
  await app.settle();
  assert.deepEqual((await stored(app)).steps, []);

  await app.button('Koche ich').click();
  await app.settle();
  await app.button('Schritte vorschlagen').click();
  while (google.requests.length < 2) await app.settle();
  await page.getByRole('button', { name: 'Zurück', exact: true }).click();
  await app.settle();
  await app.button('Löschen').click();
  second.open();
  await app.settle();
  assert.deepEqual(await app.db('getAll', 'dishes'), []);
  await app.button('Rückgängig').click();
  await page.getByRole('button', { name: /^Testpfanne/ }).waitFor();
  assert.deepEqual((await stored(app)).steps, []);
});
