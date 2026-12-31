// Entering without the AI: exact amounts, remembered meals, favorites and repeating, by hand, goal and sums.
import assert from 'node:assert/strict';
import { mealAnswer, onBoth } from './helpers.js';

onBoth('exact amounts are computed from the table, without asking', { ai: true }, async (app) => {
  await app.enter('250 g Magerquark, 30 g Haferflocken');
  const row = app.meal('Magerquark, Haferflocken');
  await row.waitFor();
  assert.match(await row.innerText(), /\d{3} kcal\n+\d+ g Eiweiß/);
  assert.equal(await app.page.getByRole('textbox', { name: 'Was hast du gegessen?' }).inputValue(), '');
  assert.equal(app.google.requests.length, 0);
});

onBoth('without the AI a text is kept, opened for filling in, and remembered after that', async (app) => {
  const { page } = app;
  await app.enter('Pausenbrot');
  await page.getByText('Werte fehlen.', { exact: true }).waitFor();
  await app.settle();
  assert.equal(await page.getByText('0 kcal').count(), 0);
  await app.button('Von Hand eintragen').click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('textbox', { name: 'Lebensmittel' }).fill('Vollkornbrot');
  await sheet.getByRole('textbox', { name: 'Menge' }).fill('90');
  await sheet.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
  await page.getByRole('region', { name: 'Summe' }).getByText(/kcal/).waitFor();
  const kcal = await page.getByRole('region', { name: 'Summe' }).locator('strong').innerText();

  await app.button('Heute').first().click();
  await app.heading('Heute').waitFor();
  await app.settle();
  await app.enter('pausenbrot');
  await app.meal('Pausenbrot').nth(1).waitFor();
  assert.match(await app.meal('Pausenbrot').nth(1).innerText(), new RegExp(`${kcal} kcal`));
  assert.equal(app.google.requests.length, 0);
});

onBoth('a meal by hand, a changed amount, the goal and the sums of the day', async (app) => {
  const { page } = app;
  await app.button('Tagesziel festlegen').click();
  await app.heading('Meine Angaben').waitFor();
  await app.tab('Mehr'); // from that page to the start of the tab
  await page.getByRole('textbox', { name: 'Kalorien' }).fill('2.000');
  await page.getByRole('textbox', { name: 'Eiweiß' }).fill('100');
  await app.tab('Heute');
  await app.settle();

  await app.button('Von Hand').click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('textbox', { name: 'Lebensmittel' }).fill('Kantinenauflauf');
  await sheet.getByRole('textbox', { name: 'Menge' }).fill('300');
  await sheet.getByRole('button', { name: 'Eintragen', exact: true }).click();
  await sheet.getByRole('alert').getByText(/kcal je 100 g/).waitFor();
  await sheet.getByRole('textbox', { name: 'kcal je 100 g' }).fill('150,5');
  await sheet.getByRole('textbox', { name: 'Eiweiß je 100 g' }).fill('8');
  await sheet.getByRole('button', { name: 'Eintragen', exact: true }).click();
  await app.meal('Kantinenauflauf').waitFor();
  assert.match(await app.summary(), /452 von 2\.000 kcal\n+24 von 100 g Eiweiß/);

  await app.meal('Kantinenauflauf').click();
  await app.settle();
  const grams = page.getByRole('textbox', { name: 'Kantinenauflauf, Gramm' });
  await grams.fill('');
  await grams.pressSequentially('200,5');
  assert.equal(await grams.inputValue(), '200,5');
  await page.getByRole('radio', { name: '2', exact: true }).check();
  await app.button('Heute').first().click();
  assert.match(await app.summary(), /604 von 2\.000 kcal/);
  await app.reload();
  assert.match(await app.summary(), /604 von 2\.000 kcal/);
});

onBoth('favorites and „nochmal wie …“ enter a meal again, and can be taken back', async (app) => {
  const { page } = app;
  await app.enter('200 g Magerquark');
  await app.meal('Magerquark').click();
  await app.settle();
  await app.button('Favorit').click();
  await app.button('Heute').first().click();
  await app.settle();
  for (const chip of ['Favoriten', 'Nochmal wie …']) {
    await app.button(chip).click();
    await page.getByRole('dialog').getByRole('button', { name: /^Magerquark/ }).click();
  }
  await app.meal('Magerquark').nth(2).waitFor();
  await app.button('Rückgängig').click();
  await app.meal('Magerquark').nth(2).waitFor({ state: 'detached' });
  assert.equal(await app.meal('Magerquark').count(), 2);
});

onBoth('after midnight „Heute“ is empty, and a forgotten meal goes to the day before', { clock: '2027-01-05T23:58:00+01:00' }, async (app) => {
  const { page } = app;
  await app.enter('200 g Magerquark');
  await app.meal('Magerquark').waitFor();
  await page.clock.fastForward('03:00');
  await app.meal('Magerquark').waitFor({ state: 'detached' });

  await app.tab('Verlauf');
  // The fake clock moves performance.now, which the guard against double taps reads: a script's click passes it.
  const tap = (locator) => locator.dispatchEvent('click');
  await tap(page.getByRole('button', { name: /^Gestern/ }));
  await page.getByRole('textbox', { name: 'Was hast du gegessen?' }).fill('100 g Haferflocken');
  await tap(app.button('Eintragen'));
  await app.meal('Haferflocken').waitFor();
  assert.match(await app.meal('Haferflocken').innerText(), /12:00/);
  await tap(app.meal('Haferflocken'));
  await tap(app.button('Zurück'));
  await app.heading('Gestern').waitFor();
  await tap(page.locator('.btn.back'));
  await app.heading('Verlauf').waitFor();
  assert.match(await page.locator('.week').innerText(), /Ø \d/);
});

onBoth('a food named without an amount gets the usual one, and says so', async (app) => {
  for (const grams of [300, 320, 340]) await app.enter(`${grams} g Magerquark`);
  await app.enter('Magerquark');
  await app.meal('Magerquark').nth(3).waitFor();
  await app.meal('Magerquark').nth(3).dispatchEvent('click');
  await app.page.getByText('320 g Magerquark, wie sonst').waitFor();
});

onBoth('an assumed amount of the AI gives way to the usual one', { ai: true }, async (app) => {
  for (const grams of [300, 320, 340]) await app.enter(`${grams} g Magerquark`);
  const answer = mealAnswer('Quark mit Obst', [['Magerquark', 250, 67, 12], ['Banane', 120, 90, 1]]);
  app.google.answers = [{ ...answer, items: answer.items.map((item) => ({ ...item, assumed: true })) }];
  await app.enter('Magerquark mit Obst');
  await app.meal('Quark mit Obst').waitFor();
  await app.meal('Quark mit Obst').dispatchEvent('click');
  await app.page.getByText('320 g Magerquark, wie sonst').waitFor();
});
