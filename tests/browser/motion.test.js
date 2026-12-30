// Motion inside a screen and what stays in place: positions and presence, no timing.
import assert from 'node:assert/strict';
import { EVENING, fakeMicrophone, onBoth, seed, storedMeal, until } from './helpers.js';

fakeMicrophone();

const meals = (n) => Array.from({ length: n }, (_, i) => storedMeal(`m${i}`, `Testbrei ${i + 1}`, [['Testbrei', 200, 150]],
  { at: `2027-01-05T${String(7 + i).padStart(2, '0')}:00:00+01:00` }));
const field = (app) => app.page.getByRole('textbox', { name: 'Was hast du gegessen?' });
const scrolled = (app) => app.page.evaluate(() => document.querySelector('main').scrollTop);
const box = (locator) => locator.boundingBox();

// The ids of the animations started on anything in main from now on.
const watchMotion = (app) => app.page.evaluate(() => {
  window.__motion = [];
  const real = Element.prototype.animate;
  Element.prototype.animate = function animate(frames, options) {
    window.__motion.push({ id: options.id, first: frames[0] });
    return real.call(this, frames, options);
  };
});
const motion = async (app) => (await app.page.evaluate(() => window.__motion)).map((entry) => entry.id);

// Whether a row lies wholly above the tab bar.
async function inSight(app, locator) {
  const [row, tabs] = [await box(locator), await box(app.page.locator('#tabs'))];
  return row.y >= 0 && row.y + row.height <= tabs.y;
}

onBoth('what moves on the same screen slides, what is new fades; not while typing, nor with reduced motion',
  { clock: EVENING }, async (app) => {
    const { page } = app;
    await seed(app, meals(2));
    await watchMotion(app);
    await app.enter('neues testessen');
    await app.meal('neues testessen').waitFor().catch(() => {});
    const seen = await motion(app);
    assert.ok(seen.includes('appear') && seen.includes('slide'), seen.join());

    // A render while somebody types moves nothing.
    await field(app).click();
    await page.evaluate(() => { window.__motion = []; });
    await field(app).pressSequentially('abc');
    await page.evaluate(async () => {
      const db = await import(new URL('db.js', location.href).href);
      await db.deleteRecord('meals', 'm0');
      new BroadcastChannel('food-changes').postMessage({ hidden: true });
    });
    assert.deepEqual(await motion(app), []);

    await page.emulateMedia({ reducedMotion: 'reduce' });
    await field(app).fill('noch ein testessen');
    await app.button('Eintragen').click();
    assert.deepEqual(await motion(app), []);
  });

onBoth('a screen never starts from nothing, and its title is there at once', { clock: EVENING }, async (app) => {
  const { page } = app;
  await seed(app, meals(12));
  await watchMotion(app);
  await page.locator('.meal-row').first().click();
  const screen = (await page.evaluate(() => window.__motion)).find((entry) => entry.id === 'screen');
  assert.ok(screen.first.opacity >= 0.4);
  await app.settle();
  await page.locator('.btn.back').click();
  await app.settle();
  await page.evaluate(() => { document.querySelector('main').scrollTop = 500; });
  await app.tab('Verlauf');
  await app.tabButton('Heute').click();
  assert.equal(await page.locator('#top-bar').evaluate((el) => getComputedStyle(el).opacity), '1');
  await app.tabButton('Heute').click();
  await until(async () => await scrolled(app) === 0, 'the top');
});

onBoth('after „Eintragen“ the keyboard goes and the new row is in sight, one entry after another', { clock: EVENING }, async (app) => {
  await seed(app, meals(6));
  for (const name of ['erstes testessen', 'zweites testessen']) {
    await field(app).click();
    await field(app).fill(name);
    await app.button('Eintragen').click();
    assert.equal(await app.page.evaluate(() => document.activeElement.tagName === 'TEXTAREA'), false);
    const row = app.page.locator('.meal-row').filter({ hasText: 'Testgericht' }).last();
    await row.waitFor();
    await until(() => inSight(app, row), 'the row above the bar');
  }
});

onBoth('meals that wait are not said to be estimated, and „Warum?“ leads to the reason', { ai: true, clock: EVENING }, async (app) => {
  const { page, google } = app;
  const gate = google.gate();
  google.answers = [{ after: gate.after, value: 400 }, 400];
  await app.enter('eins testessen');
  await app.enter('zwei testessen');
  assert.match(await app.summary(), /\+ 2 werden geschätzt/);
  gate.open();
  await page.getByRole('button', { name: '+ 2 warten · Warum?' }).waitFor();
  await page.evaluate(() => { document.querySelector('main').scrollTop = 0; });
  await page.getByRole('button', { name: /Warum\?/ }).click();
  const card = page.locator('.card.notice').filter({ hasText: 'Zu „Mehr“' });
  await until(() => inSight(app, card), 'the card');
});

onBoth('„Fertig“ lies where „Sprechen“ was, and a double tap does not hit it', { ai: true }, async (app) => {
  const { page, google } = app;
  const speak = await box(app.button('Sprechen'));
  const centre = [speak.x + speak.width / 2, speak.y + speak.height / 2];
  await page.touchscreen.tap(...centre);
  await app.button('Fertig').waitFor();
  await page.touchscreen.tap(...centre);
  const done = await box(app.button('Fertig'));
  assert.ok(Math.abs(done.y - speak.y) < 2 && done.x < centre[0] && done.x + done.width > centre[0]);
  await page.getByText('Ich höre zu …').waitFor();
  assert.equal(google.requests.length, 0);
});

onBoth('picked pictures have their places at once, and „Eintragen“ says that it has heard', { ai: true }, async (app) => {
  const { page } = app;
  // The pictures are not made small before the gate opens.
  await page.evaluate(() => {
    const real = HTMLImageElement.prototype.decode;
    const gate = new Promise((done) => { window.__open = done; });
    HTMLImageElement.prototype.decode = async function decode() {
      await gate;
      return real.call(this);
    };
  });
  const png = await page.evaluate(() => {
    const canvas = document.createElement('canvas');
    return canvas.toDataURL('image/png').split(',')[1];
  });
  const chooser = page.waitForEvent('filechooser');
  await app.button('Foto').click();
  await (await chooser).setFiles([1, 2].map((i) => ({ name: `t${i}.png`, mimeType: 'image/png', buffer: Buffer.from(png, 'base64') })));
  await until(async () => await page.locator('.shot.coming').count() === 2, 'two places');
  await app.button('Eintragen').click();
  await app.button('Moment …').waitFor();
  await page.evaluate(() => window.__open());
  await app.meal('Testgericht').waitFor();
  assert.equal(await page.locator('.shot').count(), 0);
});

onBoth('a chosen day keeps the cards as high as they are, and taking it back keeps the chart', { clock: '2027-06-30T12:00:00+02:00' },
  async (app) => {
    const { page } = app;
    const day = (ago) => new Date(Date.parse('2027-06-30T12:00:00Z') - ago * 864e5).toISOString().slice(0, 10);
    // Some days look incomplete and say so, which makes their text longer.
    await seed(app, Array.from({ length: 30 }, (_, i) => storedMeal(`s${i}`, 'Testbrei',
      [['Testbrei', i % 5 ? 600 : 100, 300]], { at: `${day(i + 1)}T12:00:00+02:00` })));
    for (const width of [320, 390]) {
      await page.setViewportSize({ width, height: 700 });
      await app.tab('Heute');
      await app.tab('Auswertung');
      const chart = page.locator('svg.chart[aria-label^="Kalorien"]');
      await chart.scrollIntoViewIfNeeded();
      await chart.press('End');
      const heights = () => page.locator('.stat').evaluateAll((cards) => cards.map((el) => Math.round(el.getBoundingClientRect().height)));
      const first = await heights();
      for (let i = 0; i < 6; i += 1) {
        await chart.press('ArrowLeft');
        assert.deepEqual(await heights(), first, `${width}`);
      }
      // Clicked by the page itself, so that nothing is scrolled to reach the button. Only a page that is scrolled far
      // enough can hold the chart in place.
      await page.evaluate(() => { document.querySelector('main').scrollTop = 300; });
      const place = () => chart.evaluate((el) => el.getBoundingClientRect().top);
      const top = await place();
      await page.getByRole('button', { name: 'Auswahl aufheben' }).evaluate((el) => el.click());
      const now = await place();
      assert.ok(Math.abs(now - top) < 2, `${width}: ${now} ${top}`);
    }
  });

onBoth('a key that was just checked is said to work on the folded row', async (app) => {
  await app.db('putValue', 'ai', { on: true, key: 'invented-test-key' });
  await app.reload();
  await app.tab('Mehr');
  await app.button('Schlüssel prüfen').click();
  await app.page.getByRole('button', { name: /Gerade geprüft/ }).waitFor();
});

onBoth('what reading the fridge says stands below the list, where what it finds will be', { ai: true, clock: EVENING }, async (app) => {
  const { page, google } = app;
  await app.db('putValue', 'intro', 'done');
  await app.db('putValue', 'fridge', { day: '2027-01-05', items: [{ name: 'Testmöhre' }] });
  await app.reload();
  const gate = google.gate();
  google.answers = [{ after: gate.after, value: { found: ['Testlauch'] } }];
  await app.tab('Essen');
  const png = await page.evaluate(() => document.createElement('canvas').toDataURL('image/png').split(',')[1]);
  const top = (await box(page.locator('.tags'))).y;
  const chooser = page.waitForEvent('filechooser');
  await app.button('Foto').click();
  await (await chooser).setFiles({ name: 't.png', mimeType: 'image/png', buffer: Buffer.from(png, 'base64') });
  const reading = page.getByText('Wird gelesen …');
  await reading.waitFor();
  assert.ok((await box(reading)).y > top);
  assert.equal((await box(page.locator('.tags'))).y, top);
  gate.open();
  await reading.waitFor({ state: 'detached' });
});
