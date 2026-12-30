// The calculated daily goal: entering what it needs, typing over it, and that it stays on the device.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { mealAnswer, onBoth, seed, storedMeal, until } from './helpers.js';

const NOON = '2027-01-05T12:00:00+01:00';
// The control example: 2250 kcal and 50 g.
const BODY = { sex: 'f', born: 1987, height: 170, weight: 65, work: 'mixed', sport: 'none' };

const radio = (app, name) => app.page.getByRole('radio', { name, exact: true });
const field = (app, name) => app.page.getByRole('textbox', { name, exact: true });
const auto = (app) => app.page.getByRole('switch', { name: 'Automatisch berechnen' });
const profile = (app) => app.db('getValue', 'profile');
const shows = async (app, pattern) => {
  await app.tab('Heute');
  assert.match(await app.summary(), pattern);
  await app.tab('Einstellungen');
};

onBoth('the data entered from „Heute“ gives the goal; a typed number wins until it is emptied', { clock: NOON }, async (app) => {
  const { page } = app;
  await app.button('Tagesziel festlegen').click();
  await app.heading('Meine Angaben').waitFor();
  await app.settle();
  await radio(app, 'Frau').check();
  await field(app, 'Geburtsjahr').pressSequentially('1987');
  await field(app, 'Größe').pressSequentially('170');
  await field(app, 'Gewicht').pressSequentially('65,0');
  assert.equal(await field(app, 'Gewicht').inputValue(), '65,0');
  await radio(app, 'Sitzen, etwas gehen und stehen').check();
  await radio(app, 'Keinen').check();
  await page.getByText('Berechnet: 2.250 kcal und 50 g Eiweiß am Tag.').waitFor();
  assert.deepEqual((await profile(app)).body, BODY);
  await app.button('Heute').first().click();
  await app.heading('Heute').waitFor();
  await app.settle();
  assert.match(await app.summary(), /von 2\.250 kcal\n+0 von 50 g/);

  // The tab comes back to the page that was left; a second tap leads to its start.
  await app.tabButton('Einstellungen').click();
  await app.heading('Meine Angaben').waitFor();
  await app.tab('Einstellungen');
  assert.equal(await field(app, 'Kalorien').getAttribute('placeholder'), '2.250 automatisch');
  await field(app, 'Kalorien').fill('1999');
  await shows(app, /von 1\.999 kcal\n+0 von 50 g/);
  await field(app, 'Kalorien').fill('');
  await shows(app, /von 2\.250 kcal/);

  await radio(app, 'Abnehmen').check();
  await shows(app, /von 1\.800 kcal/);
  await radio(app, 'Zunehmen').check();
  await shows(app, /von 2\.450 kcal/);
  await page.getByText('So wird gerechnet').click();
  await page.getByText('1.352 kcal').waitFor();
  await radio(app, 'Halten').check();
  await page.getByText('× 1,65').waitFor(); // still unfolded

  await auto(app).uncheck();
  assert.equal(await app.button('Meine Angaben').count(), 0);
  assert.equal(await field(app, 'Kalorien').getAttribute('placeholder'), 'kein Ziel');
  await app.tab('Heute');
  await app.button('Tagesziel festlegen').click();
  await app.heading('Einstellungen').waitFor();
  await auto(app).check();
  await shows(app, /von 2\.250 kcal/);
});

onBoth('under 18 nothing is calculated, and the hint says why', { clock: NOON }, async (app) => {
  const { page } = app;
  await app.db('putValue', 'profile', { body: { ...BODY, born: 2012 } });
  await app.reload();
  await app.tab('Einstellungen');
  await page.locator('.group-note').getByText('Unter 18, in der Schwangerschaft').waitFor();
  assert.equal(await field(app, 'Kalorien').getAttribute('placeholder'), 'kein Ziel');
  await app.button('Meine Angaben').click();
  await app.settle();
  await field(app, 'Größe').fill('17');
  await field(app, 'Gewicht').focus();
  await page.getByText('Größe: 100 bis 250.').waitFor();
  assert.equal((await profile(app)).body.height, null);
});

onBoth('a backup carries the data and brings the goal back', { clock: NOON }, async (app) => {
  const { page } = app;
  await app.db('putValue', 'profile', { body: BODY });
  await app.reload();
  await app.tab('Einstellungen');
  const download = page.waitForEvent('download');
  await app.button('Sicherung erstellen').click();
  const file = await readFile(await (await download).path());
  assert.deepEqual(JSON.parse(file).profile.body, BODY);
  await app.button('Alles löschen').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Alles löschen' }).click();
  await page.getByText('Alles gelöscht').waitFor();
  assert.equal(await field(app, 'Kalorien').getAttribute('placeholder'), 'kein Ziel');
  const chooser = page.waitForEvent('filechooser');
  await app.button('Sicherung wiederherstellen').click();
  await (await chooser).setFiles({ name: 'x.json', mimeType: 'application/json', buffer: file });
  await page.getByRole('dialog').getByRole('button', { name: 'Überschreiben' }).click();
  await page.getByText('Sicherung wiederhergestellt').waitFor();
  assert.equal(await field(app, 'Kalorien').getAttribute('placeholder'), '2.250 automatisch');
});

onBoth('nothing about the body is in a request', { clock: NOON }, async (app) => {
  const { google } = app;
  google.answers = [mealAnswer('Zauberbrei', [['Zauberbrei', 200, 100, 5]])];
  const body = { sex: 'm', born: 1953, height: 187, weight: 113.7, work: 'heavy', sport: 'two' };
  // Leaving the app sends the check of the stored meal.
  await seed(app, [storedMeal('a', 'Zauberkuchen', [['Zauberkuchen', 100, 300]])], { profile: { body, weights: [{ day: '2026-12-02', kg: 119.3 }, { day: '2027-01-04', kg: 113.7 }] } });
  await app.enter('Zauberbrei');
  await until(() => google.requests.length === 1 && google.starts.length >= 1, 'a quick and a background request');
  const sent = JSON.stringify([google.requests.map((r) => r.body), google.starts.map((s) => s.body)]);
  assert.doesNotMatch(sent, /1953|187|113[.,]7|119[.,]3|2026-12-02|4\.?500|Gewicht|Geschlecht|Geburt|heavy/);
});
