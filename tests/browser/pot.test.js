// Cooking ahead, the rest: what the card of the stock opens, and eating or leaving while cooking.
import assert from 'node:assert/strict';
import { onBoth } from './helpers.js';

const NOON = '2027-01-05T12:00:00+01:00';
const rice = { name: 'Reis, roh', grams: 60, kcal100: 350, protein100: 7, carbs100: 78, fat100: 1, from: 'table' };
const mince = { name: 'Rinderhackfleisch, roh', grams: 125, kcal100: 200, protein100: 20, carbs100: 0, fat100: 14, from: 'table' };
const dish = {
  id: 'd-test', name: 'Testeintopf', minutes: 40, reheats: true, items: [mince, rice], steps: ['Alles anbraten.', 'Köcheln lassen.'],
  origin: 'own',
};

const stock = (app) => app.db('getAll', 'prepared');
const meals = (app) => app.db('getAll', 'meals');
const card = (app) => app.page.getByRole('region', { name: 'Testeintopf' });
const uses = async (app) => (await app.db('getValue', 'profile'))?.dishes['d-test']?.count ?? 0;

async function openCooking(app) {
  await app.db('putRecord', 'dishes', dish);
  await app.reload();
  await app.tab('Einstellungen');
  await app.button('Meine Gerichte').click();
  await app.settle();
  await app.page.getByRole('button', { name: /^Testeintopf/ }).click();
  await app.settle();
  await app.button('Koche ich').click();
  await app.settle();
}

onBoth('the card opens the entry: correcting, weighing the pot, throwing away', { clock: NOON }, async (app) => {
  const { page } = app;
  await openCooking(app);
  await app.button('Gekocht, in den Vorrat').click();
  await app.settle(); // back to the dish
  await app.tab('Heute');
  await card(app).getByRole('button', { name: /noch 3 Portionen/ }).click();
  await app.settle();
  await page.getByText('Gekocht: Heute').waitFor();
  await page.getByRole('textbox', { name: 'Portionen übrig' }).fill('2');
  await page.getByText('noch 2 Portionen', { exact: true }).waitFor();
  await app.button('Topf wiegen').click();
  await page.getByRole('textbox', { name: 'Inhalt jetzt' }).fill('900');
  await page.getByRole('textbox', { name: 'Meine Portion' }).fill('450');
  await page.getByText(/≈ 1 Portion, 460 kcal/).waitFor();
  await app.button('Diese Portion gegessen').click();
  await page.getByText('noch 1 Portion', { exact: true }).waitFor();
  assert.equal(await page.getByRole('textbox', { name: 'Inhalt jetzt' }).inputValue(), '450');
  await app.reload();
  await card(app).getByRole('button', { name: /noch 1 Portion/ }).click();
  await app.settle();
  await app.button('Wegwerfen').click();
  await app.heading('Heute').waitFor();
  assert.deepEqual(await stock(app), []);
  await app.button('Rückgängig').click();
  await card(app).getByText('noch 1 Portion').waitFor();
});

onBoth('„Gegessen“ while cooking enters one portion, and the screen stays on only there', { clock: NOON }, async (app) => {
  const { page } = app;
  await app.context.addInitScript(() => {
    window.__locks = 0;
    Object.defineProperty(navigator, 'wakeLock', { value: { request: async () => {
      window.__locks += 1;
      return { addEventListener() {}, release: async () => { window.__locks -= 1; } };
    } } });
  });
  await openCooking(app);
  await page.waitForFunction(() => window.__locks === 1);
  await app.button('Gegessen').click();
  await app.heading('Testeintopf').waitFor();
  await page.waitForFunction(() => window.__locks === 0);
  assert.deepEqual([(await stock(app)).length, (await meals(app)).length, await uses(app)], [0, 1, 1]);
  await app.button('Rückgängig').click();
  assert.deepEqual([(await meals(app)).length, await uses(app)], [0, 0]);
});
