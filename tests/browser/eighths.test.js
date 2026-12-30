// A portion in steps of an eighth: in a meal and when eating from what was cooked ahead.
import assert from 'node:assert/strict';
import { cutOff, onBoth, storedMeal, until, visibility } from './helpers.js';

const NOON = '2027-01-05T12:00:00+01:00';
const meal = () => storedMeal('m1', 'Testbrei', [['Zauberbrei', 400, 100]], { at: NOON, state: 'checked' });
const cooked = (left) => ({
  id: 'p1', dishId: 'd1', name: 'Testtopf', cookedAt: '2027-01-05', portions: 3, left, potGrams: null,
  items: [{ name: 'Zauberbrei', grams: 400, kcal100: 100, protein100: 8, carbs100: 10, fat100: 2, from: 'table' }],
});

async function openMeal(app, stored = meal()) {
  await app.db('putRecord', 'meals', stored);
  await app.reload();
  await app.page.getByRole('button', { name: /Testbrei/ }).click();
  await app.settle();
}

const more = (app) => app.button('Ein Achtel mehr').click();
const less = (app) => app.button('Ein Achtel weniger').click();
const shown = (app) => app.page.locator('.amount output [aria-hidden]').textContent();
const spoken = (app) => app.page.locator('.amount output .sr-only').textContent();
const kcal = (app) => app.page.locator('.total-kcal strong').textContent();
const stored = async (app) => app.db('getRecord', 'meals', 'm1');
const chosen = (app) => app.page.locator('.portion input:checked').count();

onBoth('a meal in eighths: many taps are one change', { clock: NOON }, async (app) => {
  const { page } = app;
  await openMeal(app);
  await page.evaluate(() => {
    window.__told = 0;
    const post = BroadcastChannel.prototype.postMessage;
    BroadcastChannel.prototype.postMessage = function count(data) { window.__told += 1; return post.call(this, data); };
  });
  for (let i = 0; i < 3; i += 1) await more(app);
  await less(app);
  await less(app);
  assert.equal(await shown(app), '1⅛');
  assert.equal(await spoken(app), '1 und ein Achtel Portionen');
  assert.equal(await kcal(app), '450');
  assert.equal(await chosen(app), 0);
  await until(async () => (await stored(app)).portion === 1.125, 'stored');
  assert.equal((await stored(app)).byHand, true);
  // One write of the meal and one of the time of the last change, as with a quick choice.
  const told = await page.evaluate(() => window.__told);
  await page.evaluate(() => { window.__told = 0; });
  await page.getByRole('radio', { name: '2', exact: true }).check();
  await app.settle();
  assert.equal(told, await page.evaluate(() => window.__told));
  assert.equal(await shown(app), '2');
  assert.equal((await stored(app)).portion, 2);
});

onBoth('steps that are still pending are stored by going back, hiding and a quick choice', { clock: NOON }, async (app) => {
  const { page } = app;
  await openMeal(app);
  await more(app);
  await more(app);
  await page.goBack();
  await until(async () => (await stored(app)).portion === 1.25, 'after going back');
  await app.heading('Heute').waitFor();
  await app.settle();
  await page.getByRole('button', { name: /Testbrei/ }).click();
  await app.settle();
  await more(app);
  await visibility(page, 'hidden');
  await until(async () => (await stored(app)).portion === 1.375, 'after leaving');
  await visibility(page, 'visible');
  await more(app);
  await page.getByRole('radio', { name: '½', exact: true }).check();
  await app.settle();
  await page.waitForTimeout(1200);
  assert.equal((await stored(app)).portion, 0.5);
  // Down to an eighth and no further.
  for (let i = 0; i < 3; i += 1) await less(app);
  assert.equal(await shown(app), '⅛');
  assert.ok(await app.button('Ein Achtel weniger').isDisabled());
});

onBoth('from the stock in eighths, never more than is left, and one tap stays one portion', { clock: NOON }, async (app) => {
  const { page } = app;
  await app.db('putRecord', 'prepared', cooked(1.25));
  await app.reload();
  const card = page.getByRole('region', { name: 'Testtopf' });
  await card.getByText('noch 1¼ Portionen').waitFor();
  await card.getByRole('button', { name: 'Andere Menge' }).click();
  const sheet = page.getByRole('dialog');
  assert.equal(await sheet.getByRole('button', { name: /gegessen$/ }).count(), 2);
  for (let i = 0; i < 2; i += 1) await more(app);
  assert.equal(await shown(app), '1¼');
  assert.ok(await app.button('Ein Achtel mehr').isDisabled());
  for (let i = 0; i < 9; i += 1) await less(app);
  assert.equal(await shown(app), '⅛');
  await sheet.getByRole('button', { name: '⅛ Portion eintragen' }).click();
  await card.getByText('noch 1⅛ Portionen').waitFor();
  const [entry] = await app.db('getAll', 'prepared');
  assert.equal(entry.left, 1.125);
  const [eaten] = await app.db('getAll', 'meals');
  assert.equal(eaten.portion, 0.125);
  await card.getByRole('button', { name: /noch 1⅛ Portionen/ }).click();
  await app.settle();
  const left = page.getByRole('textbox', { name: 'Portionen übrig' });
  assert.equal(await left.inputValue(), '1,125');
  await left.fill('2,25');
  await page.getByText('noch 2¼ Portionen', { exact: true }).waitFor();
  assert.equal(await left.inputValue(), '2,25');
});

onBoth('the steps fit on a narrow screen with large text, in the meal and the sheet', { clock: NOON }, async (app) => {
  const { page } = app;
  await page.setViewportSize({ width: 320, height: 640 });
  await app.db('putRecord', 'prepared', cooked(3));
  await openMeal(app, { ...meal(), portion: 3.875 });
  await page.evaluate(() => { document.documentElement.style.fontSize = '150%'; });
  assert.equal(await shown(app), '3⅞');
  assert.deepEqual(await cutOff(page), []);
  const box = await app.button('Ein Achtel mehr').boundingBox();
  assert.ok(box.width >= 44 && box.height >= 44, JSON.stringify(box));
  await page.goBack();
  await app.settle();
  await page.getByRole('region', { name: 'Testtopf' }).getByRole('button', { name: 'Andere Menge' }).click();
  await app.settle();
  assert.deepEqual(await cutOff(page), []);
});
