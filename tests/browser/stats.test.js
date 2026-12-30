// „Auswertung“: what it shows with nothing, with little and with half a year, picking a day, and the history of the goal.
import assert from 'node:assert/strict';
import { cutOff, onBoth, visibility } from './helpers.js';

const NOON = '2027-06-30T12:00:00+02:00';
const body = { sex: 'f', born: 1991, height: 172, weight: 66, work: 'mixed', sport: 'one' };
const profile = (app) => app.db('getValue', 'profile');
const cards = (page) => page.locator('main .stat h2').allTextContents();
const card = (page, title) => page.locator('main .stat').filter({ has: page.getByRole('heading', { name: title, exact: true }) });
const chart = (page, title) => card(page, title).locator('svg.chart[role="img"]').first();

/** Invented meals on the `days` days before today, a weight every third day. */
async function seed(app, days, extra = {}) {
  await app.page.evaluate(async ({ days: count, stored }) => {
    const db = await import(new URL('db.js', location.href).href);
    const two = (n) => String(n).padStart(2, '0');
    const day = (ago) => {
      const d = new Date();
      d.setDate(d.getDate() - ago);
      return `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`;
    };
    const weights = [];
    const writes = [];
    for (let ago = count; ago >= 1; ago -= 1) {
      if (ago % 3 === 1) weights.push({ day: day(ago), kg: 66 + (ago % 5) / 10 });
      // Two meals a day: a day with one entry looks incomplete and would count in nothing.
      for (const [id, at] of [['n', '08:30'], ['m', '12:30']]) {
        writes.push(db.putRecord('meals', {
          id: `${id}${ago}`, at: `${day(ago)}T${at}:00`, source: 'text', input: 'testbrei', name: `Testbrei ${ago}`, portion: 1,
          items: [{ name: 'Testbrei', grams: 250, kcal100: 380 + (ago % 7) * 10, protein100: 18, carbs100: 40, fat100: 12, from: 'ai' }],
          assumption: '', state: 'estimated', byHand: false, favorite: false, photo: null,
        }));
      }
    }
    await Promise.all(writes);
    await db.putValue('profile', { ...stored, weights });
  }, { days, stored: { body, ...extra } });
  await app.reload();
  await app.tab('Auswertung');
}

onBoth('a fresh app shows one short card and the way to „Heute“', { clock: NOON }, async (app) => {
  const { page } = app;
  await app.tab('Auswertung');
  assert.deepEqual(await cards(page), []);
  await page.getByText('Noch nichts zum Auswerten.').waitFor();
  await app.button('Zu „Heute“').click();
  await app.heading('Heute').waitFor();
});

onBoth('after a few days: no line and no choice of period, what is missing is named', { clock: NOON }, async (app) => {
  const { page } = app;
  await seed(app, 4);
  assert.deepEqual(await cards(page), ['Gewicht', 'Kalorien', 'Dein Bedarf zum Halten', 'Nährwerte', 'Wann du isst']);
  assert.equal(await page.getByRole('radio', { name: '3 Monate' }).count(), 0);
  assert.match(await card(page, 'Kalorien').innerText(), /Schnitt seit dem Start/);
  assert.match(await card(page, 'Kalorien').innerText(), /Die Linie erscheint ab 10 eingetragenen Tagen/);
  assert.match(await card(page, 'Dein Bedarf zum Halten').innerText(), /4 von 10/);
  assert.match(await card(page, 'Wann du isst').innerText(), /ab 14 Tagen/);
  assert.doesNotMatch(await page.locator('main').innerText(), /NaN|undefined|null|Infinity/);
});

onBoth('half a year: periods, the estimate, the nutrients, all text whole at 320 px with large text', { clock: NOON }, async (app) => {
  const { page } = app;
  await seed(app, 180);
  await page.getByText('91 von 91 Tagen eingetragen · heute zählt nicht').waitFor();
  assert.match(await card(page, 'Kalorien').innerText(), /kcal am Tag\s+Schnitt der letzten 30 Tage/);
  assert.match(await card(page, 'Dein Bedarf zum Halten').innerText(), /≈.*bis.*Nach der Formel/s);
  await page.getByRole('radio', { name: '1 Jahr' }).check();
  await page.getByText('180 von 180 Tagen eingetragen · heute zählt nicht').waitFor();
  await page.getByRole('radio', { name: 'Fett' }).check();
  assert.match(await chart(page, 'Nährwerte').getAttribute('aria-label'), /^Fett, 1 Jahr: Schnitt der letzten 30 Tage \d+ g am Tag\.$/);
  await page.setViewportSize({ width: 320, height: 640 });
  await page.evaluate(() => { document.documentElement.style.fontSize = '150%'; });
  for (const look of ['light', 'dark']) {
    await page.evaluate((value) => { document.documentElement.dataset.look = value; }, look);
    assert.deepEqual(await cutOff(page), [], look);
  }
});

onBoth('a day is picked by tap or arrow keys, stays, leads to „Verlauf“ and back', { clock: NOON }, async (app) => {
  const { page } = app;
  await seed(app, 60);
  const kcal = chart(page, 'Kalorien');
  assert.equal(await kcal.evaluate((el) => getComputedStyle(el).touchAction), 'pan-y');
  await kcal.scrollIntoViewIfNeeded();
  const before = (await kcal.boundingBox()).y;
  await kcal.click({ position: { x: 290, y: 40 } });
  await card(page, 'Kalorien').getByRole('button', { name: /mit Mahlzeiten ansehen/ }).waitFor();
  // The cards above show the day too and change their height: the chart stays under the finger.
  assert.ok(Math.abs((await kcal.boundingBox()).y - before) < 2);
  const picked = await card(page, 'Kalorien').locator('.figure').innerText();
  await kcal.press('ArrowRight');
  const next = await card(page, 'Kalorien').locator('.figure').innerText();
  assert.notEqual(next, picked);
  // Another render keeps it.
  await page.getByRole('radio', { name: '4 Wochen' }).check();
  await page.getByRole('radio', { name: '3 Monate' }).check();
  assert.equal(await card(page, 'Kalorien').locator('.figure').innerText(), next);
  await card(page, 'Kalorien').getByRole('button', { name: /mit Mahlzeiten ansehen/ }).click();
  await app.settle();
  await page.locator('.meal-row').first().waitFor();
  await app.button('Auswertung').first().click();
  await app.heading('Auswertung').waitFor();
  await app.settle();
  assert.equal(await card(page, 'Kalorien').locator('.figure').innerText(), next);
  await card(page, 'Kalorien').getByRole('button', { name: 'Auswahl aufheben' }).click();
  await card(page, 'Kalorien').locator('.hero', { hasText: 'kcal' }).waitFor();
  await page.getByRole('button', { name: 'Auswahl aufheben' }).waitFor({ state: 'detached' });
  // A day that the chosen period no longer shows is not picked any more.
  await chart(page, 'Kalorien').press('Home');
  await page.getByRole('radio', { name: '4 Wochen' }).check();
  await page.getByRole('button', { name: 'Auswahl aufheben' }).waitFor({ state: 'detached' });
});

onBoth('a day that loses its values is not picked any more; another tab’s meals show', { clock: NOON }, async (app) => {
  const { page } = app;
  await seed(app, 2);
  await chart(page, 'Kalorien').press('Home');
  await card(page, 'Kalorien').getByRole('button', { name: /mit Mahlzeiten ansehen/ }).waitFor();
  const other = await app.context.newPage();
  await other.goto(app.server.url);
  await other.getByRole('heading', { level: 1 }).waitFor();
  await other.evaluate(async () => {
    const db = await import(new URL('db.js', location.href).href);
    await db.deleteRecord('meals', 'm2');
    await db.deleteRecord('meals', 'n2');
    new BroadcastChannel('food-changes').postMessage({ hidden: true });
  });
  await visibility(page, 'visible');
  await page.getByText('1 von 1 Tag eingetragen', { exact: false }).waitFor();
  await page.getByRole('button', { name: 'Auswahl aufheben' }).waitFor({ state: 'detached' });
  await other.close();
});

onBoth('the history of the goal follows a weight, its undo and a new day, and never goes to Google',
  { clock: NOON, ai: true }, async (app) => {
    const { page, google } = app;
    await app.db('putValue', 'profile', { body, weights: [] });
    await app.reload();
    const first = (await profile(app)).goalLog;
    assert.equal(first.length, 1);
    assert.equal(first[0].day, '2027-06-30');
    await page.clock.fastForward('24:00:00');
    await visibility(page, 'visible');
    await page.locator('.weight-row').click();
    await page.getByLabel('Gewicht in kg').fill('90');
    await page.getByRole('button', { name: 'Speichern' }).click();
    await page.getByText(/^Ziel jetzt/).waitFor();
    const log = (await profile(app)).goalLog;
    assert.deepEqual(log.map((e) => e.day), ['2027-06-30', '2027-07-01']);
    assert.ok(log[1].kcal > log[0].kcal);
    await app.button('Rückgängig').click();
    assert.deepEqual((await profile(app)).goalLog, first);
    await app.enter('Zauberbrei');
    await app.meal('Testgericht').waitFor();
    assert.doesNotMatch(JSON.stringify(google.requests), /goalLog|2027-06-30|"weights"/);
  });

onBoth('with large text at 320 px the shares of a young profile stay whole and say „seit dem Start“', { clock: NOON }, async (app) => {
  const { page } = app;
  await seed(app, 20);
  await page.getByRole('heading', { name: 'Kalorien je Wochentag, seit dem Start' }).waitFor();
  await page.setViewportSize({ width: 320, height: 640 });
  await page.evaluate(() => { document.documentElement.style.fontSize = '150%'; });
  assert.deepEqual(await cutOff(page), []);
});
