// Cooking ahead: cook for three days, eat each portion with one tap, the third day, the question after it, and taking
// things back. The clock is moved, the app reloaded in between.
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
const nextDay = (app) => app.page.clock.fastForward('24:00:00');

async function openCooking(app) {
  await app.db('putRecord', 'dishes', dish);
  await app.reload();
  await app.tab('Mehr');
  await app.button('Meine Gerichte').click();
  await app.settle();
  await app.page.getByRole('button', { name: /^Testeintopf/ }).click();
  await app.settle();
  await app.button('Koche ich').click();
  await app.settle();
}

onBoth('cook for three days and eat each portion with one tap', { clock: NOON }, async (app) => {
  const { page } = app;
  await openCooking(app);
  await page.getByText('375 g').waitFor(); // 3 × 125 g
  await app.button('Für mich: eine Portion mehr').click();
  await page.getByText('500 g').waitFor();
  await app.button('Für mich: eine Portion weniger').click();
  await app.button('Aufheben für später').click();
  await page.getByText('3 Portionen aufgehoben').waitFor();
  assert.equal(await uses(app), 1);
  await app.tab('Heute');
  await card(app).getByText('noch 3 Portionen').waitFor();

  await nextDay(app);
  await app.reload();
  await card(app).getByRole('button', { name: 'Gegessen', exact: true }).click();
  await card(app).getByText('noch 2 Portionen').waitFor();
  await app.meal('Testeintopf').getByText('460 kcal').waitFor();

  await nextDay(app);
  await app.reload();
  await card(app).getByText('noch 2 Portionen · heute aufessen').waitFor();
  await card(app).getByRole('button', { name: 'Gegessen', exact: true }).click();
  await card(app).getByText('noch 1 Portion · heute aufessen').waitFor();

  await nextDay(app);
  await card(app).getByText('Noch da?').waitFor();
  assert.equal(await card(app).getByRole('button', { name: 'Gegessen', exact: true }).count(), 0);
  await card(app).getByRole('button', { name: 'Noch da', exact: true }).click();
  await card(app).getByRole('button', { name: 'Gegessen', exact: true }).waitFor();
  assert.ok((await stock(app))[0].askedAt); // stored before the app is closed
  await app.reload();
  await card(app).getByRole('button', { name: 'Gegessen', exact: true }).click();
  await card(app).waitFor({ state: 'detached' });
  assert.deepEqual([(await stock(app)).length, (await meals(app)).length], [0, 3]);

  await app.button('Rückgängig').click();
  await card(app).getByText(/noch 1 Portion/).waitFor();
  assert.deepEqual([(await stock(app))[0].left, (await meals(app)).length], [1, 2]);
  await app.reload();
  await card(app).waitFor();
  assert.equal(await uses(app), 1, 'eating from the stock is not cooking again');
});

onBoth('other amounts, „Aufgegessen“ without an entry, and throwing away with undo', { clock: NOON }, async (app) => {
  const { page } = app;
  await openCooking(app);
  await app.button('Aufheben für später').click();
  await app.settle(); // back to the dish
  await app.tab('Heute');
  await card(app).getByRole('button', { name: 'Andere Menge' }).click();
  await page.getByRole('dialog').getByRole('button', { name: '1½ Portionen gegessen' }).click();
  await card(app).getByText('noch 1½ Portionen').waitFor();
  assert.equal((await meals(app))[0].portion, 1.5);
  await card(app).getByRole('button', { name: 'Andere Menge' }).click();
  assert.equal(await page.getByRole('dialog').getByRole('button', { name: /gegessen$/ }).count(), 3);
  await page.getByRole('dialog').getByRole('button', { name: 'Abbrechen' }).click();

  // Deleting the meal leaves the stock as it is, and so does bringing it back.
  await app.settle();
  await app.meal('Testeintopf').click();
  await app.settle();
  await app.button('Löschen').click();
  await app.button('Rückgängig').click();
  await app.meal('Testeintopf').waitFor();
  assert.deepEqual([(await stock(app))[0].left, (await meals(app)).length], [1.5, 1]);

  await page.clock.fastForward(3 * 24 * 3_600_000);
  await card(app).getByRole('button', { name: 'Aufgegessen' }).click();
  await page.getByText('Nicht mehr aufgehoben. Nichts eingetragen.').waitFor();
  await card(app).waitFor({ state: 'detached' });
  assert.equal((await meals(app)).length, 1);
  await app.button('Rückgängig').click();
  await card(app).getByRole('button', { name: 'Weggeworfen' }).click();
  await card(app).waitFor({ state: 'detached' });
  await app.button('Rückgängig').click();
  await card(app).waitFor();
});
