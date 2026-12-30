// The offer to adjust the goal after the entries: offered, taken over, taken back, the way back to the formula,
// several tabs, deleting everything, and the layout. All values are invented.
import assert from 'node:assert/strict';
import { cutOff, onBoth, seed, storedMeal, visibility } from './helpers.js';

const NOON = '2027-03-01T12:00:00+01:00';
// The formula gives 2,250 kcal for keeping the weight.
const BODY = { sex: 'f', born: 1987, height: 170, weight: 65, work: 'mixed', sport: 'none' };
const profile = (app) => app.db('getValue', 'profile');
const need = (page) => page.locator('main .stat').filter({ has: page.getByRole('heading', { name: 'Dein Bedarf zum Halten' }) });

/** Two meals on each of the last 90 days and the same weight every third day: the estimate is `kcal`. */
async function fill(app, kcal, extra = {}) {
  await app.page.evaluate(async ({ total, stored }) => {
    const db = await import(new URL('db.js', location.href).href);
    const two = (n) => String(n).padStart(2, '0');
    const weights = [];
    const writes = [];
    for (let ago = 90; ago >= 1; ago -= 1) {
      const d = new Date();
      d.setDate(d.getDate() - ago);
      const day = `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
      if (ago % 3 === 0) weights.push({ day, kg: 65 });
      for (const [id, at] of [['a', '08:00'], ['b', '18:00']]) {
        writes.push(db.putRecord('meals', {
          id: `${id}${ago}`, at: `${day}T${at}:00`, source: 'hand', input: '', name: 'Testbrei', portion: 1,
          items: [{ name: 'Testbrei', grams: 500, kcal100: total / 10, protein100: 8, carbs100: 20, fat100: 5, from: 'hand' }],
          assumption: '', state: 'estimated', byHand: false, favorite: false, photo: null,
        }));
      }
    }
    await Promise.all(writes);
    await db.putValue('profile', { ...stored, weights });
  }, { total: kcal, stored: { body: BODY, ...extra } });
  await app.reload();
  await app.tab('Auswertung');
}

onBoth('offered, taken over with the history, taken back with „Rückgängig“ and „Zurück zur Formel“', { clock: NOON }, async (app) => {
  const { page } = app;
  await fill(app, 2500);
  await need(page).getByText('Dein Bedarf liegt eher bei 2.500 als bei 2.250 kcal. Tagesziel anpassen?').waitFor();
  await need(page).getByText('Tagesziel: 2.250 → 2.500 kcal').waitFor();
  await need(page).getByText('Das passt nur, wenn du fast alles eingetragen hast.').waitFor();
  assert.equal((await profile(app)).goalFit, undefined);
  await app.button('Anpassen').click();
  await page.getByText('Tagesziel jetzt 2.500 kcal').waitFor();
  assert.deepEqual((await profile(app)).goalFit, { kcal: 250, day: '2027-03-01' });
  assert.equal((await profile(app)).goalLog.at(-1).kcal, 2500);
  assert.equal(await app.button('Anpassen').count(), 0);
  await app.button('Rückgängig').click();
  await app.button('Anpassen').waitFor();
  assert.equal((await profile(app)).goalFit, undefined);
  assert.equal((await profile(app)).goalLog.at(-1).kcal, 2250);

  await app.button('Anpassen').click();
  await app.tab('Mehr');
  await page.getByText('Angepasst nach deinen Einträgen am 1. März: + 250 kcal').waitFor();
  await page.getByText('So wird gerechnet').click();
  await page.getByText('Nach deinen Einträgen').first().waitFor();
  await app.button('Meine Angaben').click();
  await app.heading('Meine Angaben').waitFor();
  await page.getByText('Angepasst nach deinen Einträgen am 1. März: + 250 kcal').waitFor();
  await page.getByText(/^Berechnet: 2\.500 kcal/).waitFor();
  await app.settle();
  await app.button('Zurück zur Formel').click();
  await page.getByText(/^Berechnet: 2\.250 kcal/).waitFor();
  assert.equal((await profile(app)).goalFit, undefined);
  await app.button('Rückgängig').click();
  await page.getByText(/^Berechnet: 2\.500 kcal/).waitFor();
  assert.deepEqual((await profile(app)).goalFit, { kcal: 250, day: '2027-03-01' });
});

onBoth('„Abnehmen“ shows the goal it leads to; a typed goal and one far off get no button', { clock: NOON }, async (app) => {
  const { page } = app;
  await fill(app, 1950, { goal: { direction: 'gain' } });
  await need(page).getByText('Dein Bedarf liegt eher bei 1.950 als bei 2.250 kcal.', { exact: false }).waitFor();
  await need(page).getByText('Tagesziel: 2.450 → 2.100 kcal').waitFor();
  await need(page).getByText('(Zunehmen)').waitFor();
  await fill(app, 2500, { goal: { kcal: 2000 } });
  await need(page).getByText('Aus deinen Daten').waitFor();
  assert.equal(await app.button('Anpassen').count(), 0);
  await fill(app, 3200);
  await need(page).getByText('lässt sich dein Tagesziel damit nicht anpassen', { exact: false }).waitFor();
  assert.equal(await app.button('Anpassen').count(), 0);
});

onBoth('it is written on top of what another tab stored, and goes with „Alles löschen“', { clock: NOON }, async (app) => {
  const { page } = app;
  await fill(app, 2500);
  const other = await app.context.newPage();
  await other.goto(app.server.url);
  await other.getByRole('heading', { level: 1 }).waitFor();
  await other.evaluate(async () => {
    const db = await import(new URL('db.js', location.href).href);
    await db.putValue('profile', { ...await db.getValue('profile'), likes: ['würzig'] });
    new BroadcastChannel('food-changes').postMessage({ hidden: true });
  });
  await visibility(page, 'visible');
  await app.button('Anpassen').click();
  await page.getByText('Tagesziel jetzt 2.500 kcal').waitFor();
  const stored = await profile(app);
  assert.deepEqual([stored.likes, stored.goalFit.kcal], [['würzig'], 250]);
  await other.close();
  await app.tab('Mehr');
  await app.button('Alles löschen').click();
  await page.locator('dialog button.danger:enabled').click();
  await page.getByText('Alles gelöscht').waitFor();
  assert.equal((await profile(app))?.goalFit, undefined);
});

onBoth('neither the adjustment nor the answers about days are in a request', { clock: NOON }, async (app) => {
  const { google } = app;
  await seed(app, [storedMeal('x', 'Zauberkuchen', [['Zauberkuchen', 100, 300]], { at: '2027-02-28T12:00:00+01:00' })],
    { profile: { body: BODY, goalFit: { kcal: 437, day: '2026-11-17' }, days: { '2027-02-28': true } } });
  await app.enter('Zauberbrei');
  await app.meal('Testgericht').waitFor();
  const sent = JSON.stringify([google.requests.map((r) => r.body), google.starts.map((s) => s.body)]);
  assert.ok(google.requests.length > 0);
  assert.doesNotMatch(sent, /goalFit|2026-11-17|\b437\b|"days"/);
});

onBoth('the offer and the line are whole at 320 and 390 px with large text, dark and light', { clock: NOON }, async (app) => {
  const { page } = app;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await fill(app, 2500, { goal: { direction: 'lose' } });
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 700 });
    await page.evaluate(() => { document.documentElement.style.fontSize = '150%'; });
    for (const look of ['dark', 'light']) {
      await page.evaluate((value) => window.appearance.set('look', value), look);
      await app.button('Anpassen').waitFor();
      assert.deepEqual(await cutOff(page), [], `${width} ${look} offer`);
    }
  }
  await app.button('Anpassen').click();
  assert.deepEqual(await cutOff(page), [], 'toast');
  await app.tab('Mehr');
  await page.getByText('So wird gerechnet').click();
  for (const look of ['dark', 'light']) {
    await page.evaluate((value) => window.appearance.set('look', value), look);
    assert.deepEqual(await cutOff(page), [], `${look} settings`);
  }
  await app.button('Meine Angaben').click();
  await app.heading('Meine Angaben').waitFor();
  assert.deepEqual(await cutOff(page), [], 'data');
});
