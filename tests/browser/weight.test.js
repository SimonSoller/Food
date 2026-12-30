// The weight on „Heute“: always in sight, changed in a sheet, and the goal follows.
import assert from 'node:assert/strict';
import { cutOff, onBoth, visibility } from './helpers.js';

const NOON = '2027-01-05T12:00:00+01:00';
const body = { sex: 'f', born: 1987, height: 170, weight: 65, work: 'mixed', sport: 'none' };
const row = (page) => page.locator('.weight-row');
const sheet = (page) => page.locator('dialog:not(.leaving)');
const input = (page) => page.locator('dialog:not(.leaving)').getByLabel('Gewicht in kg');
const profile = (app) => app.db('getValue', 'profile');

async function stored(app, value) {
  await app.db('putValue', 'profile', value);
  await app.reload();
}

async function weigh(app, text) {
  await row(app.page).click();
  await input(app.page).fill(text);
  await sheet(app.page).getByRole('button', { name: 'Speichern' }).click();
}

onBoth('a new weight changes the goal at once, and „Rückgängig“ brings back what was there', { clock: NOON }, async (app) => {
  const { page } = app;
  await stored(app, { body, weights: [{ day: '2027-01-04', kg: 65 }] });
  assert.match(await row(page).innerText(), /Gewicht\s+65,0 kg\s+gestern/);
  assert.match(await app.summary(), /von 2\.250 kcal/);

  await row(page).click();
  assert.equal(await input(page).inputValue(), '65,0');
  await sheet(page).getByRole('button', { name: '0,1 kg mehr' }).click();
  await sheet(page).getByRole('button', { name: '0,1 kg mehr' }).click();
  await sheet(page).getByRole('button', { name: '0,1 kg weniger' }).click();
  assert.equal(await input(page).inputValue(), '65,1');
  await sheet(page).getByRole('button', { name: 'Abbrechen' }).click();
  assert.equal((await profile(app)).body.weight, 65);

  await weigh(app, '80.5');
  await page.getByText(/^Ziel jetzt 2\.500 kcal und \d+ g Eiweiß$/).waitFor();
  assert.match(await row(page).innerText(), /80,5 kg\s+heute/);
  assert.match(await app.summary(), /von 2\.500 kcal/);
  assert.deepEqual((await profile(app)).weights, [{ day: '2027-01-04', kg: 65 }, { day: '2027-01-05', kg: 80.5 }]);
  await app.button('Rückgängig').click();
  assert.match(await app.summary(), /von 2\.250 kcal/);
  assert.equal((await profile(app)).body.weight, 65);
  assert.deepEqual((await profile(app)).weights, [{ day: '2027-01-04', kg: 65 }]);
});

onBoth('what is no weight is refused; an own number of kcal stays; without a weight the row asks for it',
  { clock: NOON }, async (app) => {
    const { page } = app;
    assert.match(await row(page).innerText(), /Gewicht eintragen/);
    await app.button('Tagesziel festlegen').waitFor();
    await row(page).click();
    for (const text of ['', '29', '301', '65,55', 'viel']) {
      await input(page).fill(text);
      await sheet(page).getByRole('button', { name: 'Speichern' }).click();
      await sheet(page).getByRole('alert').waitFor();
    }
    await input(page).fill('65,5');
    await sheet(page).getByRole('button', { name: 'Speichern' }).click();
    await page.getByText('Gewicht gespeichert', { exact: true }).waitFor();
    // A weight is no goal yet.
    await app.button('Tagesziel festlegen').waitFor();

    await stored(app, { body, goal: { kcal: 1900 } });
    await row(page).click();
    await sheet(page).getByText('Für die Kalorien gilt deine eigene Zahl.').waitFor();
    await input(page).fill('80');
    await sheet(page).getByRole('button', { name: 'Speichern' }).click();
    await page.getByText(/^Ziel jetzt 1\.900 kcal und \d+ g Eiweiß$/).waitFor();
  });

onBoth('a new day renames the entry; „Meine Angaben“ and „Heute“ stay in step', { clock: NOON }, async (app) => {
  const { page } = app;
  await stored(app, { body });
  // From before there was a history: no day is made up.
  assert.equal((await row(page).innerText()).replace(/[\s›]+/g, ' ').trim(), 'Gewicht 65,0 kg');
  await weigh(app, '66');
  await page.clock.fastForward('24:00:00');
  await visibility(page, 'visible');
  await page.getByText('gestern').waitFor();

  await app.tab('Einstellungen');
  await app.button('Meine Angaben').click();
  await app.settle();
  const field = page.getByLabel('Gewicht', { exact: false }).first();
  assert.equal(await field.inputValue(), '66');
  await field.fill('6');
  await field.fill('67,5');
  await field.blur();
  await app.tab('Heute');
  assert.match(await row(page).innerText(), /67,5 kg\s+heute/);
  assert.deepEqual((await profile(app)).weights, [{ day: '2027-01-05', kg: 66 }, { day: '2027-01-06', kg: 67.5 }]);
  // Emptied, the history stays.
  // The tab comes back as it was left.
  await app.tabButton('Einstellungen').click();
  await app.settle();
  await field.fill('');
  await field.blur();
  await app.tab('Heute');
  assert.equal((await profile(app)).weights.length, 2);
});

onBoth('a second tab shows the new weight', { clock: NOON }, async (app) => {
  const other = await app.context.newPage();
  await other.goto(app.server.url);
  await other.getByRole('heading', { level: 1 }).waitFor();
  await weigh(app, '70');
  await visibility(other, 'hidden');
  await other.locator('.weight-row', { hasText: '70,0 kg' }).waitFor();
  await other.close();
});

onBoth('row and sheet are not cut at 320 px with large text, light and dark', { clock: NOON }, async (app) => {
  const { page } = app;
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await stored(app, { body, goal: { kcal: 1900 }, weights: [{ day: '2026-10-05', kg: 65 }] });
  await page.evaluate(() => { document.documentElement.style.fontSize = '150%'; });
  for (const look of ['light', 'dark']) {
    await page.evaluate((value) => { document.documentElement.dataset.look = value; }, look);
    assert.deepEqual(await cutOff(page), [], look);
    await row(page).click();
    assert.deepEqual(await cutOff(page), [], `${look} sheet`);
    await sheet(page).getByRole('button', { name: 'Abbrechen' }).click();
    await sheet(page).waitFor({ state: 'detached' });
  }
});
