// Own dishes: made of a meal or from nothing, starter dishes that become own copies, the backup, and by hand.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { onBoth } from './helpers.js';

const stored = (app, name) => app.db('getAll', name);

async function openList(app) {
  await app.tab('Einstellungen');
  await app.button('Meine Gerichte').click();
  await app.settle();
}

onBoth('a meal becomes a dish, which can be changed, deleted and brought back', async (app) => {
  const { page } = app;
  await app.enter('250 g Magerquark, 30 g Haferflocken');
  await page.locator('.meal-row').click();
  await app.settle();
  await app.button('Als Gericht merken').click();
  await app.button('Zum Gericht').click();
  await app.settle();
  await page.getByRole('textbox', { name: 'Name' }).fill('Quarkschale');
  await page.getByRole('textbox', { name: 'Zeit' }).fill('5');
  await page.getByRole('switch', { name: 'Lässt sich gut aufwärmen' }).click();
  await app.button('Schritt hinzufügen').click();
  await page.getByRole('textbox', { name: 'Schritt 1' }).fill('Alles verrühren.');
  await app.button('Schritt hinzufügen').click();
  await page.getByRole('textbox', { name: 'Schritt 2' }).fill('Kalt stellen.');
  await app.button('Schritt 1 entfernen').click();
  await app.button('Rückgängig').click();
  const [dish] = await stored(app, 'dishes');
  assert.deepEqual([dish.name, dish.minutes, dish.reheats, dish.steps, dish.origin, dish.items.length],
    ['Quarkschale', 5, true, ['Alles verrühren.', 'Kalt stellen.'], 'own', 2]);

  await app.button('Löschen').click();
  await app.heading('Mahlzeit').or(app.button('Zutat hinzufügen')).first().waitFor();
  assert.equal((await stored(app, 'dishes')).length, 0);
  await app.button('Rückgängig').click();
  await app.button('Zum Gericht').waitFor();
  assert.equal((await stored(app, 'dishes')).length, 1);
});

onBoth('a dish from nothing gets its ingredients like a meal', async (app) => {
  const { page } = app;
  await openList(app);
  await page.getByText('Noch keine Gerichte.').waitFor();
  await app.button('Neues Gericht').click();
  await app.settle();
  await page.getByRole('textbox', { name: 'Name' }).fill('Haferbrei');
  await app.button('Zutat hinzufügen').click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('textbox', { name: 'Lebensmittel' }).fill('Haferflocken');
  await sheet.getByRole('textbox', { name: 'Menge' }).fill('50');
  await sheet.getByRole('button', { name: 'Hinzufügen', exact: true }).click();
  await page.getByRole('textbox', { name: 'Haferflocken, Gramm' }).fill('60');
  await page.getByRole('button', { name: 'Meine Gerichte', exact: true }).click();
  await page.getByRole('button', { name: /^Haferbrei.*kcal/ }).waitFor();
});

onBoth('only used starter dishes are listed; changing one makes an own copy', async (app) => {
  const { page } = app;
  await app.db('putValue', 'profile', { dishes: { 'starter-chili': { count: 1 } } });
  await app.reload();
  await openList(app);
  assert.equal(await page.locator('.meal-row').count(), 1);
  await page.getByRole('button', { name: /^Chili con Carne/ }).click();
  await app.settle();
  assert.deepEqual(await stored(app, 'dishes'), [], 'looking at it stores nothing');
  await page.getByRole('textbox', { name: 'Mais, Dose, Gramm' }).fill('70');
  const [copy] = await stored(app, 'dishes');
  assert.deepEqual([copy.id, copy.origin, copy.items.find((item) => item.name === 'Mais, Dose').grams],
    ['starter-chili', 'own', 70]);
  await app.reload();
  await openList(app);
  assert.equal(await page.locator('.meal-row').count(), 1, 'the copy stands in for the starter');
});

onBoth('a backup brings back dishes and the stock, without the starters nobody changed', async (app) => {
  const { page } = app;
  const item = { name: 'Reis, roh', grams: 60, kcal100: 350, protein100: 7, carbs100: 78, fat100: 1, from: 'table' };
  const dish = { id: 'd1', name: 'Testpfanne', minutes: 10, reheats: true, items: [item], steps: ['Braten.'], origin: 'own' };
  const entry = {
    id: 'p1', dishId: 'd1', name: 'Testpfanne', cookedAt: new Date().toISOString().slice(0, 10), portions: 3, left: 2,
    items: [item], potGrams: 1200,
  };
  await app.db('putRecord', 'dishes', dish);
  await app.db('putRecord', 'prepared', entry);
  await app.db('putValue', 'profile', { dishes: { d1: { count: 1, last: entry.cookedAt } } });
  await app.reload();
  await app.tab('Einstellungen');
  const download = page.waitForEvent('download');
  await app.button('Sicherung erstellen').click();
  const file = await readFile(await (await download).path(), 'utf8');
  assert.deepEqual(JSON.parse(file).dishes.map((d) => d.id), ['d1']);

  await app.button('Alles löschen').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Alles löschen' }).click();
  await page.getByText('Alles gelöscht').waitFor();
  assert.deepEqual([await stored(app, 'dishes'), await stored(app, 'prepared')], [[], []]);

  const chooser = page.waitForEvent('filechooser');
  await app.button('Sicherung wiederherstellen').click();
  await (await chooser).setFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(file) });
  await page.getByRole('dialog').getByText('ein Gericht').waitFor();
  await page.getByRole('dialog').getByRole('button', { name: 'Überschreiben' }).click();
  await page.getByText('Sicherung wiederhergestellt').waitFor();
  assert.deepEqual(await stored(app, 'dishes'), [dish]);
  assert.deepEqual(await stored(app, 'prepared'), [entry]);
  await app.tab('Heute');
  await page.getByRole('region', { name: 'Testpfanne' }).getByText('noch 2 Portionen').waitFor();
});

onBoth('by hand, a food of the table needs no values; an unknown one asks for them', async (app) => {
  const { page } = app;
  await app.button('Von Hand').click();
  const sheet = page.getByRole('dialog');
  const kcal = sheet.getByRole('textbox', { name: 'kcal je 100 g' });
  const food = sheet.getByRole('textbox', { name: 'Lebensmittel' });
  assert.equal(await kcal.count(), 0);
  await food.fill('Magerqu');
  await sheet.getByRole('button', { name: /^Magerquark/ }).click();
  await sheet.getByText(/kcal · .* g Eiweiß je 100 g, Nährwerttabelle/).waitFor();
  assert.deepEqual([await kcal.count(), await sheet.locator('.suggestions').count()], [0, 0]);
  await sheet.getByRole('button', { name: 'Werte ändern' }).click();
  assert.notEqual(await kcal.inputValue(), '');
  await food.fill('Zauberriegel');
  assert.equal(await kcal.inputValue(), '');
  await kcal.fill('400');
  await sheet.getByRole('textbox', { name: 'Menge' }).fill('40');
  await sheet.getByRole('button', { name: 'Eintragen' }).click();
  await app.meal('Zauberriegel').getByText('160 kcal').waitFor();
});
