// At 320 px nothing is cut or reaches past the edge, in both looks, also with long names.
import assert from 'node:assert/strict';
import { onBoth } from './helpers.js';

const LONG = 'Vollkorn-Dinkelbrötchen mit Hüttenkäse und Tomaten';
const item = { name: LONG, grams: 1250, kcal100: 250, protein100: 20, carbs100: 30, fat100: 5, from: 'ai' };
const meal = (id, at, extra) => ({
  id, at, source: 'text', input: 'zwei Brötchen', name: LONG, portion: 1, items: [item, { ...item, unsure: true, kcal100: null }],
  assumption: '2 Brötchen, 40 g Käse angenommen', state: 'estimated', byHand: false, favorite: true, photo: null, ...extra,
});

// Elements past the edge of the screen, and texts cut off inside their box.
const cut = (page) => page.evaluate(() => {
  const root = document.querySelector('dialog[open]') ?? document.body;
  return [...root.querySelectorAll('*')].filter((el) => {
    if (el.closest('.sr-only, #top-bar, .back-title, dialog.leaving, svg') || !el.getClientRects().length) return false;
    const box = el.getBoundingClientRect();
    if (box.right > innerWidth + 0.5 || box.left < -0.5) return true;
    return el.matches('button, span, strong, small, label, p, h1, h2, a') && el.scrollWidth > el.clientWidth + 1 && el.clientWidth > 0;
  }).map((el) => `${el.tagName} ${el.className} ${el.textContent.slice(0, 30)}`);
});

onBoth('no screen cuts a text at 320 px, dark and light', async (app) => {
  const { page } = app;
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: 'reduce' }); // no screen sliding in while it is measured
  const now = new Date().toISOString();
  await app.db('putRecord', 'meals', meal('a', now));
  await app.db('putRecord', 'meals', meal('b', now, { state: 'waiting', items: [] }));
  await app.db('putRecord', 'meals', meal('c', '2025-01-02T12:00:00+01:00'));
  await app.db('putValue', 'ai', { on: true, key: 'invented' });
  await app.db('putValue', 'aiError', { kind: 'region', message: 'Google bietet die kostenlose Stufe für dieses Konto oder Land nicht an.' });
  await app.db('putValue', 'profile', { goal: { kcal: 20000, protein: 1000 } });
  await app.reload();
  const fine = async (where) => assert.deepEqual(await cut(page), [], where);

  for (const look of ['dark', 'light']) {
    await page.evaluate((value) => window.appearance.set('look', value), look);
    await app.tab('Heute');
    await fine(`${look} Heute`);
    await app.button('Von Hand').click();
    await page.getByRole('textbox', { name: 'Lebensmittel' }).fill('Quark');
    await fine(`${look} by hand`);
    await page.getByRole('button', { name: 'Abbrechen' }).click();
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    await app.button('Favoriten').click();
    await fine(`${look} favorites`);
    await page.getByRole('button', { name: 'Schließen' }).click();
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    await app.meal(LONG).first().click();
    await app.settle();
    await fine(`${look} meal`);
    await page.locator('.item-open').first().click();
    await fine(`${look} ingredient`);
    await page.getByRole('button', { name: 'Abbrechen' }).click();
    await page.getByRole('dialog').waitFor({ state: 'detached' });
    await app.tab('Verlauf');
    await fine(`${look} Verlauf`);
    await page.getByRole('button', { name: /^Do\., 2\.1\./ }).click();
    await app.settle();
    await fine(`${look} day`);
    await app.tabButton('Verlauf').click();
    await app.tab('Einstellungen');
    await fine(`${look} Einstellungen`);
    // A tab comes back as it was left; a second tap leads to its start.
    await app.tabButton('Heute').click();
    await app.tabButton('Heute').click();
    await app.heading('Heute').waitFor();
  }
});
