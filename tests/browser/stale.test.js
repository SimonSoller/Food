// What is open must not act on something else than what was opened: an ingredient sheet, the grams field and the
// values changed by hand while the AI replaces them.
import assert from 'node:assert/strict';
import { checkAnswer, EVENING, onBoth, seed, storedMeal, until } from './helpers.js';

const NOON = '2027-01-05T14:00:00+01:00';
const CHANGED = 'Die Mahlzeit hat sich inzwischen geändert.';
const mealOf = (app, id) => app.db('getRecord', 'meals', id);
const names = async (app) => (await mealOf(app, 'm1')).items.map((item) => item.name);
const stew = () => storedMeal('m1', 'Eintopf', [['Zauberrübe', 100, 300], ['Zauberkorn', 50, 400]]);
const newer = checkAnswer([1, [['Zauberbutter', 5, 700, 1], ['Zauberrübe', 100, 300, 10], ['Zauberkorn', 50, 400, 10]], 'x']);

// The meal is open while its check is under way; `check()` lets the answer arrive.
async function openChecked(app) {
  await seed(app, [stew()]);
  await until(() => app.google.starts.length > 0, 'start');
  await app.meal('Eintopf').click();
  await app.settle();
  return async () => {
    app.google.starts[0].entry.value = newer;
    await app.page.clock.fastForward(20_000);
    await until(async () => (await mealOf(app, 'm1')).state === 'checked', 'checked');
  };
}

onBoth('an ingredient sheet left open does not delete or change another ingredient', { clock: EVENING }, async (app) => {
  const { page } = app;
  const check = await openChecked(app);
  await page.locator('.item-open').filter({ hasText: 'Zauberrübe' }).click();
  await check();
  await app.button('Zutat löschen').click();
  await page.getByText(CHANGED).waitFor();
  assert.deepEqual(await names(app), ['Zauberbutter', 'Zauberrübe', 'Zauberkorn']);

  await page.locator('.item-open').filter({ hasText: 'Zauberbutter' }).click();
  await page.getByRole('dialog').getByRole('textbox', { name: 'Menge' }).fill('90');
  const meal = await mealOf(app, 'm1');
  await app.db('putRecord', 'meals', { ...meal, items: meal.items.slice(1) });
  // As another tab or a new estimate would: the list changes under the open sheet.
  await page.evaluate(() => new BroadcastChannel('food-changes').postMessage({ hidden: false }));
  await page.evaluate(() => {
    Object.defineProperty(document, 'visibilityState', { configurable: true, get: () => 'visible' });
    document.dispatchEvent(new Event('visibilitychange'));
  });
  await page.locator('.item-open').filter({ hasText: 'Zauberbutter' }).waitFor({ state: 'detached' });
  await app.button('Übernehmen').click();
  await page.getByText(CHANGED).waitFor();
  assert.deepEqual((await mealOf(app, 'm1')).items.map((item) => item.grams), [100, 50]);
});

onBoth('a grams field that is still focused does not overwrite a new ingredient', { clock: EVENING }, async (app) => {
  const { page } = app;
  await seed(app, [storedMeal('m1', 'Eintopf', [['Zauberrübe', 100, 300]])]);
  await until(() => app.google.starts.length > 0, 'start');
  await app.meal('Eintopf').click();
  await app.settle();
  const field = page.getByRole('textbox', { name: 'Zauberrübe, Gramm' });
  await field.focus();
  app.google.starts[0].entry.value = checkAnswer([1, [['Zauberrübe', 300, 300, 10]], 'x']);
  await page.clock.fastForward(20_000);
  await until(async () => (await mealOf(app, 'm1')).state === 'checked', 'checked');
  await page.waitForFunction(() => document.activeElement.value === '300');
  await field.fill('3');
  await page.getByText(CHANGED).waitFor();
  assert.equal(await field.inputValue(), '300');
  assert.equal((await mealOf(app, 'm1')).items[0].grams, 300);
  // Typed again it counts, also digit by digit.
  await field.fill('2');
  await field.fill('25');
  await until(async () => (await mealOf(app, 'm1')).items[0].grams === 25, 'the typed grams');
});

onBoth('estimating anew keeps „changed by hand“ until the new values are there', { clock: NOON }, async (app) => {
  const { google, page } = app;
  await seed(app, [storedMeal('m1', 'Eintopf', [['Zauberrübe', 100, 300]], { byHand: true })]);
  google.answers = [500];
  await app.meal('Eintopf').click();
  await app.settle();
  await app.button('Neu schätzen').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Neu schätzen' }).click();
  await page.getByText('Google hat nicht geantwortet.').waitFor();
  await app.reload(); // a restart while it waits
  assert.equal((await mealOf(app, 'm1')).byHand, true);
  await app.meal('Eintopf').click();
  await app.settle();
  await app.button('Alte Werte behalten').click();
  await page.getByText('Alte Werte behalten').waitFor({ state: 'detached' });
  assert.equal((await mealOf(app, 'm1')).byHand, true);

  google.answers = [{ name: 'Anderer Name', assumption: '', items: [
    { name: 'Zauberkorn', grams: 50, kcal100: 400, protein100: 10, carbs100: 1, fat100: 1 },
  ] }];
  await app.settle();
  await app.button('Neu schätzen').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Neu schätzen' }).click();
  await until(async () => (await mealOf(app, 'm1')).items[0].name === 'Zauberkorn', 'the new values');
  const meal = await mealOf(app, 'm1');
  assert.deepEqual([meal.byHand, meal.name], [false, 'Eintopf']);
});

onBoth('a dish step removed from under a focused field is not overwritten', async (app) => {
  const { page } = app;
  const dish = { id: 'd1', name: 'Testtopf', minutes: 10, reheats: false, items: [], steps: ['Eins', 'Zwei'], origin: 'own' };
  await app.db('putRecord', 'dishes', dish);
  await app.reload();
  await app.tab('Einstellungen');
  await app.button('Meine Gerichte').click();
  await app.settle();
  await page.getByRole('button', { name: /^Testtopf/ }).click();
  await app.settle();
  const first = page.getByRole('textbox', { name: 'Schritt 1' });
  await first.focus();
  await app.db('putRecord', 'dishes', { ...dish, steps: ['Zwei'] });
  await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')));
  await page.waitForFunction(() => document.activeElement.value === 'Zwei');
  await first.pressSequentially('x');
  await page.getByText('Das Gericht hat sich inzwischen geändert.').waitFor();
  assert.deepEqual((await app.db('getRecord', 'dishes', 'd1')).steps, ['Zwei']);
});
