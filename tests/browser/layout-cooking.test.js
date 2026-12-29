// At 320 px nothing of the dishes and the stock is cut or reaches past the edge, in both looks, also with long names.
import assert from 'node:assert/strict';
import { cutOff, onBoth } from './helpers.js';

const LONG = 'Vollkorn-Dinkelbrötchen mit Hüttenkäse und Tomaten';
const item = { name: LONG, grams: 1250, kcal100: 250, protein100: 20, carbs100: 30, fat100: 5, from: 'ai' };
const dish = { id: 'd1', name: LONG, minutes: 40, reheats: true, items: [item], steps: [`${LONG} ${LONG}.`], origin: 'own' };
const entry = (id, ago) => ({
  id, dishId: 'd1', name: LONG, cookedAt: new Date(Date.now() - ago * 86_400_000).toISOString().slice(0, 10), portions: 12,
  left: 11.5, items: [item], potGrams: 20000,
});

onBoth('no screen of cooking ahead cuts a text at 320 px, dark and light', async (app) => {
  const { page } = app;
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await app.db('putRecord', 'dishes', dish);
  await app.db('putRecord', 'dishes', { ...dish, id: 'd2', name: 'Suppe', steps: [] });
  await app.db('putRecord', 'prepared', entry('p1', 0));
  await app.db('putRecord', 'prepared', entry('p2', 5));
  await app.db('putValue', 'ai', { on: true, key: 'invented' });
  await app.reload();
  const fine = async (where) => assert.deepEqual(await cutOff(page), [], where);
  // A scripted click counts at once after a change of screen.
  const go = (locator) => locator.dispatchEvent('click');

  for (const look of ['dark', 'light']) {
    await page.evaluate((value) => window.appearance.set('look', value), look);
    await app.tab('Heute');
    await fine(`${look} cards`);
    await app.settle(); // a real tap right after a change of screen does not count
    await page.getByRole('button', { name: 'Andere Menge' }).click();
    await fine(`${look} amounts`);
    await page.getByRole('button', { name: 'Abbrechen' }).click();
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    await go(page.locator('.stock-open').last());
    await fine(`${look} entry`);
    await go(app.button('Heute').first());
    await app.heading('Heute').waitFor(); // back through the history takes a moment
    await app.tab('Einstellungen');
    await go(app.button('Meine Gerichte'));
    await fine(`${look} dishes`);
    await go(page.locator('.meal-row').filter({ hasText: LONG }));
    await fine(`${look} dish`);
    await go(app.button('Koche ich'));
    while (await app.button('Eine Portion mehr').isEnabled()) await app.button('Eine Portion mehr').click();
    await fine(`${look} cooking`);
    await go(app.tabButton('Einstellungen'));
    await app.heading('Einstellungen').waitFor();
    await go(app.button('Meine Gerichte'));
    await go(page.locator('.meal-row').filter({ hasText: 'Suppe' }));
    await go(app.button('Koche ich'));
    await fine(`${look} cooking without steps`);
    await go(app.tabButton('Einstellungen'));
    await app.heading('Einstellungen').waitFor();
  }
});
