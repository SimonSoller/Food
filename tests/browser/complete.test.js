// Days that look incomplete: the card on „Heute“, the day in „Verlauf“, the list in „Auswertung“, adding to such a
// day, several tabs and the layout. All values are invented.
import assert from 'node:assert/strict';
import { cutOff, mealAnswer, onBoth, storedMeal, visibility } from './helpers.js';

const NOON = '2027-03-10T12:00:00+01:00';
const BODY = { sex: 'f', born: 1987, height: 170, weight: 65, work: 'mixed', sport: 'none' };
const stored = async (app) => (await app.db('getValue', 'profile')).days;
const meal = (id, day, time, kcal) => storedMeal(id, `Brei ${id}`, [['Zauberbrei', kcal / 2, 200]], { at: `${day}T${time}:00+01:00` });

// The 7th and the 9th have one small entry, the 8th is whole.
async function fill(app) {
  for (const one of [meal('a', '2027-03-07', '12:00', 500), meal('b', '2027-03-08', '08:00', 900),
    meal('c', '2027-03-08', '18:00', 1100), meal('d', '2027-03-09', '12:00', 620)]) {
    await app.db('putRecord', 'meals', one);
  }
  await app.db('putValue', 'profile', { body: BODY, weights: [{ day: '2027-03-01', kg: 65 }] });
  await app.reload();
}

const card = (page) => page.getByRole('region', { name: 'Gestern' });
const counts = (page) => page.getByRole('switch', { name: 'Zählt in der Auswertung' });

onBoth('„Heute“ asks about yesterday; „Ja, alles“ and „Rückgängig“; „Nachtragen“ opens the day', { clock: NOON }, async (app) => {
  const { page } = app;
  await fill(app);
  await card(page).getByText('Gestern: 620 kcal, 1 Eintrag. Hast du alles eingetragen?').waitFor();
  await card(page).getByRole('button', { name: 'Ja, alles' }).click();
  await card(page).waitFor({ state: 'detached' });
  assert.deepEqual(await stored(app), { '2027-03-09': true });
  await app.button('Rückgängig').click();
  await card(page).waitFor();
  assert.equal(await stored(app), undefined);
  await card(page).getByRole('button', { name: 'Nachtragen' }).click();
  await page.getByText('Bis dahin zählt der Tag nicht mit.', { exact: false }).waitFor();
  await app.settle();
  await app.button('Heute').first().click();
  await app.heading('Heute').waitFor();
});

onBoth('„Heute“ asks one question at a time', { clock: NOON, ai: true }, async (app) => {
  const { page } = app;
  await fill(app);
  await card(page).waitFor();
  const product = page.getByRole('region', { name: 'Packung fotografieren' });
  assert.equal(await product.count(), 0);
  await card(page).getByRole('button', { name: 'Ja, alles' }).click();
  await product.waitFor();
});

onBoth('on a day: marked in the list, answered, changed; adding a meal drops a „no“', { clock: NOON, ai: true }, async (app) => {
  const { page } = app;
  await fill(app);
  await app.tab('Verlauf');
  const row = page.locator('[data-key$=":days"] .nav-row').filter({ hasText: 'Gestern' });
  assert.match(await row.innerText(), /unvollständig\?/);
  assert.match(await page.locator('.week').innerText(), /2\.000.*1 Tag eingetragen · 1 zählt nicht mit/s);
  await row.click();
  await page.getByText('620 kcal, 1 Eintrag. Hast du alles eingetragen?', { exact: false }).waitFor();
  assert.equal(await counts(page).isChecked(), false);
  await app.settle();
  await app.button('Nein').click();
  await page.getByText('Hast du alles eingetragen?', { exact: false }).waitFor({ state: 'detached' });
  assert.deepEqual(await stored(app), { '2027-03-09': false });
  await counts(page).click();
  assert.deepEqual(await stored(app), { '2027-03-09': true });
  await counts(page).click();
  assert.deepEqual(await stored(app), { '2027-03-09': false });
  // Something added: the day is judged anew, and with two entries and enough it counts by itself.
  app.google.answers = [mealAnswer('Zauberauflauf', [['Zauberzutat', 500, 300, 10]])];
  await app.enter('Zauberauflauf');
  await app.meal('Zauberauflauf').waitFor();
  assert.equal(await stored(app), undefined);
  assert.equal(await counts(page).isChecked(), true);
});

onBoth('„Auswertung“ names the days left out and lists them; each is answered with one tap', { clock: NOON }, async (app) => {
  const { page } = app;
  await fill(app);
  await app.tab('Auswertung');
  const line = page.getByRole('button', { name: '2 Tage sehen unvollständig aus und zählen nicht mit' });
  const kcal = page.locator('main .stat').filter({ has: page.getByRole('heading', { name: 'Kalorien', exact: true }) });
  assert.match(await kcal.innerText(), /2\.000\s+kcal am Tag/);
  await kcal.getByText('Zählt nicht mit').waitFor();
  assert.equal(await kcal.locator('svg.chart circle.faint').count(), 2);
  // A day left out can still be picked, and says why.
  await kcal.locator('svg.chart[role="img"]').press('End');
  await kcal.getByText('Zählt nicht mit: Der Tag ist unvollständig.').waitFor();
  await line.click();
  const sheet = page.locator('dialog[open]');
  const day = (name) => sheet.getByRole('region', { name });
  await day('Gestern').getByRole('button', { name: 'Ja, alles' }).click();
  await day('Gestern').getByText('620 kcal, 1 Eintrag · zählt mit').waitFor();
  assert.deepEqual(await stored(app), { '2027-03-09': true });
  await day('Gestern').getByRole('button', { name: 'Nein' }).click();
  await day('Gestern').getByText('· zählt nicht mit').waitFor();
  await sheet.getByRole('button', { name: 'Schließen' }).click();
  await page.getByRole('button', { name: '2 Tage zählen nicht mit' }).click();
  await app.settle();
  await page.locator('dialog[open]').getByRole('button', { name: 'Öffnen' }).first().click();
  await counts(page).waitFor();
  await app.settle();
  await app.button('Auswertung').first().click();
  await app.heading('Auswertung').waitFor();
});

onBoth('three open days or more can be answered at once, and taken back', { clock: NOON }, async (app) => {
  const { page } = app;
  await fill(app);
  await app.tab('Auswertung');
  const all = page.locator('dialog[open]').getByRole('button', { name: 'Alle: alles eingetragen' });
  await page.getByRole('button', { name: /^2 Tage sehen/ }).click();
  await page.locator('dialog[open]').getByRole('button', { name: 'Schließen' }).waitFor();
  assert.equal(await all.count(), 0);
  await page.locator('dialog[open]').getByRole('button', { name: 'Schließen' }).click();
  await app.db('putRecord', 'meals', meal('f', '2027-03-05', '12:00', 400));
  await app.db('putValue', 'profile', { ...await app.db('getValue', 'profile'), days: { '2027-03-01': false } });
  await app.reload();
  await app.tab('Auswertung');
  await page.getByRole('button', { name: /^3 Tage sehen/ }).click();
  await app.settle();
  await all.click();
  await page.getByText('3 Tage zählen mit').waitFor();
  assert.deepEqual(await stored(app), { '2027-03-01': false, '2027-03-05': true, '2027-03-07': true, '2027-03-09': true });
  await app.button('Rückgängig').click();
  await page.getByRole('button', { name: /^3 Tage sehen/ }).waitFor();
  assert.deepEqual(await stored(app), { '2027-03-01': false });
});

onBoth('an answer of another tab is taken over, and written on top of', { clock: NOON }, async (app) => {
  const { page } = app;
  await fill(app);
  const other = await app.context.newPage();
  await other.goto(app.server.url);
  await other.getByRole('heading', { level: 1 }).waitFor();
  await other.evaluate(async () => {
    const db = await import(new URL('db.js', location.href).href);
    await db.putValue('profile', { ...await db.getValue('profile'), days: { '2027-03-07': true } });
    new BroadcastChannel('food-changes').postMessage({ hidden: true });
  });
  await visibility(page, 'visible');
  await card(page).getByRole('button', { name: 'Ja, alles' }).click();
  await card(page).waitFor({ state: 'detached' });
  assert.deepEqual(await stored(app), { '2027-03-07': true, '2027-03-09': true });
  await other.close();
});

onBoth('card, day, line and list are whole at 320 px with large text, dark and light', { clock: NOON }, async (app) => {
  const { page } = app;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await fill(app);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.evaluate(() => { document.documentElement.style.fontSize = '150%'; });
  const fine = async (where) => {
    for (const look of ['dark', 'light']) {
      await page.evaluate((value) => window.appearance.set('look', value), look);
      assert.deepEqual(await cutOff(page), [], `${where} ${look}`);
    }
  };
  await card(page).waitFor();
  await fine('today');
  await app.tab('Verlauf');
  await fine('history');
  await page.locator('.nav-row').filter({ hasText: 'Gestern' }).click();
  await counts(page).waitFor();
  await fine('day');
  await app.settle();
  await app.tab('Auswertung');
  await fine('stats');
  await page.getByRole('button', { name: /zählen nicht mit/ }).click();
  await fine('sheet');
});
