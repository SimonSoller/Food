// „Schritte vorschlagen“ with the faked Google: the answer, overload, quota and no network.
import assert from 'node:assert/strict';
import { onBoth } from './helpers.js';

const NOON = '2027-01-05T12:00:00+01:00';
const STEPS = { steps: ['Alles anbraten.', 'Köcheln lassen.'] };
const rice = { name: 'Reis, roh', grams: 60, kcal100: 350, protein100: 7, carbs100: 78, fat100: 1, from: 'table' };
const dish = { id: 'd-test', name: 'Testpfanne', minutes: 0, reheats: false, items: [rice], steps: [], origin: 'own' };

const counted = async (app) => (await app.db('getValue', 'counter')).flashLite;
const stored = async (app) => (await app.db('getAll', 'dishes'))[0];

async function addDish(app) {
  await app.db('putRecord', 'dishes', dish);
  await app.reload();
}

/** From anywhere to the cooking view of the stored dish. */
async function toCooking(app) {
  await app.tab('Mehr');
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

onBoth('steps are asked for once, after an overload again a minute later', { ai: true, clock: NOON }, async (app) => {
  const { google, page } = app;
  google.answers = [503, 503, 503, STEPS];
  await openCooking(app);
  await app.button('Schritte vorschlagen').click();
  await page.getByText('Google hat nicht geantwortet. Gleich geht es von selbst weiter.').waitFor();
  assert.deepEqual([google.requests.length, await counted(app)], [3, 2]);
  await page.clock.fastForward('01:01');
  await page.getByText('Köcheln lassen.').waitFor();
  assert.deepEqual([google.requests.length, await counted(app)], [4, 3]);
  assert.match(JSON.stringify(google.requests[0].body), /Testpfanne/);
  assert.deepEqual((await stored(app)).steps, STEPS.steps);
  assert.equal(await app.button('Schritte vorschlagen').count(), 0);
});

onBoth('after a 429 the button says when it goes on; without a network it waits', { ai: true, clock: NOON }, async (app) => {
  const { google, page } = app;
  google.answers = [429, 429, STEPS];
  await openCooking(app);
  await app.context.setOffline(true);
  await app.button('Schritte vorschlagen').click();
  await page.getByText('Wartet auf Netz.').waitFor();
  assert.equal(google.requests.length, 0);
  await app.context.setOffline(false);
  await page.getByText('Heute sind keine Anfragen mehr frei. Ab 9 Uhr geht es weiter.').waitFor();
  await page.clock.fastForward('01:00:00');
  assert.equal(google.requests.length, 2);
});

onBoth('without AI there is no button', async (app) => {
  await openCooking(app);
  assert.equal(await app.button('Schritte vorschlagen').count(), 0);
});
