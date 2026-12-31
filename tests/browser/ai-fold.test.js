// The part of the settings about the key folds away once Google has taken it.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { cutOff, KEY, mealAnswer, onBoth, until, visibility } from './helpers.js';

const NOON = '2027-01-05T12:00:00+01:00';
const SHORT = 'Heute genutzt: Flash-Lite 0 von 18, Hydrogen 0 von 12, Helium 0 von 12.';
const ai = (app) => app.db('getValue', 'ai');
const field = (page) => page.getByLabel('Schlüssel', { exact: true });
const fold = (app) => app.page.getByRole('button', { name: /^Schlüssel und Hinweise/ });
const folded = async (app) => {
  await fold(app).and(app.page.locator('[aria-expanded="false"]')).waitFor();
  assert.equal(await field(app.page).count(), 0);
};

onBoth('a tested key folds away and stays so; another key opens it again', { ai: true, clock: NOON }, async (app) => {
  const { page } = app;
  await app.tab('Mehr');
  // Stored before this was remembered: open.
  assert.equal(await field(page).count(), 1);
  assert.equal(await fold(app).count(), 0);

  await app.button('Schlüssel prüfen').click();
  await folded(app);
  await page.getByRole('status').filter({ hasText: 'Der Schlüssel funktioniert.' }).waitFor();
  await page.getByText(SHORT).waitFor();
  assert.equal(await page.getByText('An Google gehen').count(), 0);
  assert.ok(await fold(app).evaluate((el) => el === document.activeElement));
  assert.equal((await ai(app)).tested, true);

  await app.reload();
  await app.tab('Mehr');
  await folded(app);
  await fold(app).click();
  await page.getByText('An Google gehen').waitFor();
  await page.getByText('Heute verbraucht: Flash-Lite 0 von 18, Hydrogen 0 von 12, Helium 0 von 12.').waitFor();
  await app.tab('Heute');
  await app.tab('Mehr');
  assert.equal(await field(page).count(), 1); // still open

  await field(page).fill('another-invented-key');
  assert.equal((await ai(app)).tested, false);
  assert.ok(await fold(app).isDisabled());
  await app.reload();
  await app.tab('Mehr');
  assert.equal(await field(page).count(), 1);
  assert.equal(await fold(app).count(), 0);
});

onBoth('an answered estimate counts as a test; a key refused later opens it with the message', { ai: true, clock: NOON },
  async (app) => {
    const { google, page } = app;
    google.answers = [mealAnswer('Zauberbrei mit Obst', [['Zauberbrei', 200, 100, 5]]), 400];
    await app.enter('Zauberbrei');
    await app.meal('Zauberbrei mit Obst').waitFor();
    await until(async () => (await ai(app)).tested === true, 'tested');
    await app.tab('Mehr');
    await folded(app);

    await app.tab('Heute');
    await app.enter('Zauberkuchen');
    await page.getByText('Google lehnt den Schlüssel ab.').waitFor();
    await app.tab('Mehr');
    await page.locator('.test-result').getByText('Google lehnt den Schlüssel ab.').waitFor();
    assert.equal(await field(page).count(), 1);
    assert.equal((await ai(app)).tested, false);
  });

onBoth('nothing folds away while the key is being typed', { ai: true, clock: NOON }, async (app) => {
  const { google, page } = app;
  const gate = google.gate();
  google.answers = [{ after: gate.after, value: mealAnswer('Zauberbrei mit Obst', [['Zauberbrei', 200, 100, 5]]) }];
  await app.enter('Zauberbrei');
  await until(() => google.requests.length === 1, 'the request');
  await app.tab('Mehr');
  await field(page).focus();
  gate.open();
  await until(async () => (await ai(app)).tested === true, 'tested');
  await app.settle();
  assert.equal(await field(page).count(), 1);
});

onBoth('the mark stays out of the backup, reaches a second tab and goes with „Alles löschen“', { ai: true, clock: NOON },
  async (app) => {
    const { page } = app;
    const other = await app.context.newPage();
    other.on('pageerror', (error) => app.errors.push(`pageerror: ${error.message}`));
    await other.goto(app.server.url);
    await other.getByRole('heading', { level: 1 }).waitFor(); // the tabs answer only once the app has started
    await other.getByRole('navigation', { name: 'Bereiche' }).getByRole('button', { name: 'Mehr' }).click();
    await field(other).waitFor();
    await visibility(other, 'hidden');
    await app.tab('Mehr');
    await app.button('Schlüssel prüfen').click();
    await folded(app);
    await other.getByRole('button', { name: /^Schlüssel und Hinweise/ }).waitFor();
    assert.equal(await field(other).count(), 0);

    const download = page.waitForEvent('download');
    await app.button('Sicherung erstellen').click();
    const file = await readFile(await (await download).path(), 'utf8');
    assert.doesNotMatch(file, /tested/);
    assert.ok(!file.includes(KEY));
    await app.button('Alles löschen').click();
    await page.getByRole('dialog').getByRole('button', { name: 'Alles löschen' }).click();
    await page.getByText('Alles gelöscht').waitFor();
    assert.equal(await ai(app), null);
    assert.equal(await fold(app).count(), 0);
  });

onBoth('folded and open, nothing is cut at 320 px, with large text, dark and light', { ai: true, clock: NOON }, async (app) => {
  const { page } = app;
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await app.db('putValue', 'ai', { on: true, key: KEY, tested: true });
  await app.reload();
  await app.tab('Mehr');
  for (const size of ['100%', '150%']) {
    await page.evaluate((value) => { document.documentElement.style.fontSize = value; }, size);
    for (const look of ['dark', 'light']) {
      await page.evaluate((value) => window.appearance.set('look', value), look);
      assert.deepEqual(await cutOff(page), [], `${size} ${look} folded`);
      await fold(app).click();
      assert.deepEqual(await cutOff(page), [], `${size} ${look} open`);
      await fold(app).click();
    }
  }
});
