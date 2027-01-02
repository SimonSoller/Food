// The shopping list of a week: sums, ticks, own things and sharing.
import assert from 'node:assert/strict';
import { cutOff, onBoth, until } from './helpers.js';
import { load, openPart } from './week-helpers.js';

// Before the first shopping day.
const THURSDAY = '2027-01-28T12:00:00+01:00';

const box = (page, name) => page.getByRole('checkbox', { name: new RegExp(`^${name}`) });
const row = (page, name) => page.locator('.check-line').filter({ has: page.getByText(name, { exact: true }) });

onBoth('sums over both people by shopping day, ticks that stay, own things', { clock: THURSDAY }, async (app) => {
  const { page } = app;
  await load(app);
  await app.settle();
  await openPart(app, 'Einkauf');
  assert.ok(await page.getByRole('radio', { name: 'Sa 30.1.' }).isChecked());
  assert.match(await row(page, 'Testkartoffeln').innerText(), /23 Stück \(1,8 kg\)/);
  assert.match(await row(page, 'Testmilch').innerText(), /1,0 l/);
  await page.getByRole('region', { name: 'Habt ihr das noch?' }).getByText('Testflocken').waitFor();
  await page.getByText('0 von 7 abgehakt').waitFor();
  const before = await row(page, 'Testmilch').boundingBox();
  await box(page, 'Testmilch').check();
  await page.getByText('1 von 7 abgehakt').waitFor();
  assert.deepEqual(await row(page, 'Testmilch').boundingBox(), before);
  await page.getByRole('textbox', { name: 'Eigene Sache' }).fill('Kaffee');
  await app.button('Dazu').click();
  await box(page, 'Kaffee').check();
  await page.getByText('2 von 8 abgehakt').waitFor();

  await app.reload();
  await app.tab('Essen');
  assert.ok(await box(page, 'Testmilch').isChecked());
  assert.ok(await box(page, 'Kaffee').isChecked());
  await page.getByText('Sa 30.1.', { exact: true }).waitFor();
  await page.getByRole('radio', { name: 'Mi 3.2.' }).check();
  assert.ok(!await box(page, 'Testmilch').isChecked());
  assert.match(await row(page, 'Testmilch').innerText(), /500 ml/);
  // Own things are on every day.
  await app.button('Kaffee löschen').click();
  assert.equal(await box(page, 'Kaffee').count(), 0);
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await box(page, 'Kaffee').waitFor();
});

onBoth('„Als Text teilen“ shares what is open inside the tap', { clock: THURSDAY }, async (app) => {
  const { page } = app;
  await load(app);
  await app.settle();
  await openPart(app, 'Einkauf');
  await page.evaluate(() => {
    navigator.share = async ({ text }) => { window.__shared = { text, inTap: !!window.event }; };
  });
  await box(page, 'Testmilch').check();
  await app.button('Als Text teilen').click();
  await page.waitForFunction(() => window.__shared);
  const shared = await page.evaluate(() => window.__shared);
  assert.ok(shared.inTap);
  assert.match(shared.text, /^Einkauf Sa 30\.1\.\n\nObst und Gemüse\n/);
  assert.match(shared.text, /- Testkartoffeln: 23 Stück \(1,8 kg\)/);
  assert.doesNotMatch(shared.text, /Testmilch/);
});

onBoth('the list cuts nothing at 320 px', { clock: THURSDAY }, async (app) => {
  const { page } = app;
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await load(app);
  await app.settle();
  await openPart(app, 'Einkauf');
  await until(async () => (await page.getByRole('checkbox').count()) > 0, 'rows');
  assert.deepEqual(await cutOff(page), []);
});
