// The backup: making and restoring it, what never goes into it, the reminder, and deleting everything.
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { KEY, onBoth } from './helpers.js';

const item = { name: 'Magerquark', grams: 250, kcal100: 67, protein100: 12, carbs100: 4, fat100: 0.3, from: 'table' };
const meal = (day, extra) => ({
  id: `m-${day}`, at: `2027-01-${String(day).padStart(2, '0')}T12:00:00+01:00`, source: 'text', input: 'Quark',
  name: `Quark ${day}`, portion: 1, items: [item], assumption: '', state: 'estimated', byHand: false, favorite: false,
  photo: null, ...extra,
});

onBoth('a backup holds no key and no photo, and brings everything back after deleting all', { ai: true }, async (app) => {
  const { page } = app;
  await app.db('putRecord', 'photos', { id: 'p1', at: Date.now(), images: ['aW52ZW50ZWQ='] });
  await app.db('putRecord', 'meals', { ...meal(5, { photo: 'p1' }), at: new Date().toISOString() });
  await app.db('putValue', 'profile', { goal: { kcal: 2000, protein: 100, direction: 'keep' } });
  await app.reload();
  await app.tab('Einstellungen');

  const download = page.waitForEvent('download');
  await app.button('Sicherung erstellen').click();
  const file = await readFile(await (await download).path(), 'utf8');
  assert.ok(!file.includes(KEY) && !file.includes('aW52ZW50ZWQ') && !file.includes('p1'));
  assert.equal(JSON.parse(file).meals.length, 1);
  await page.getByText(/^Letzte Sicherung: \d\d\.\d\d\.\d{4}$/).waitFor();

  await app.button('Alles löschen').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Alles löschen' }).click();
  await page.getByText('Alles gelöscht').waitFor();
  assert.deepEqual([await app.db('getAll', 'meals'), await app.db('getAll', 'photos'), await app.db('getValue', 'ai')], [[], [], null]);
  assert.equal(await page.getByRole('switch', { name: 'Schätzen mit KI' }).isChecked(), false);
  assert.equal(await page.getByRole('textbox', { name: 'Kalorien' }).inputValue(), '');

  const chooser = page.waitForEvent('filechooser');
  await app.button('Sicherung wiederherstellen').click();
  await (await chooser).setFiles({ name: 'sicherung.json', mimeType: 'application/json', buffer: Buffer.from(file) });
  await page.getByRole('dialog').getByRole('button', { name: 'Überschreiben' }).click();
  await page.getByText('Sicherung wiederhergestellt').waitFor();
  assert.equal(await page.getByRole('textbox', { name: 'Kalorien' }).inputValue(), '2000');
  await app.tab('Heute');
  await app.meal('Quark 5').waitFor();
  assert.match(await app.summary(), /168 von 2\.000 kcal/);
});

onBoth('a broken file changes nothing', async (app) => {
  const { page } = app;
  await app.enter('250 g Magerquark');
  await app.tab('Einstellungen');
  const chooser = page.waitForEvent('filechooser');
  await app.button('Sicherung wiederherstellen').click();
  await (await chooser).setFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"app":"other"}') });
  await page.getByRole('dialog').getByText('Das ist keine Sicherung von Food.').waitFor();
  assert.equal((await app.db('getAll', 'meals')).length, 1);
});

onBoth('after a week of entries the app reminds of a backup, which can be put off', async (app) => {
  const { page } = app;
  for (let day = 1; day <= 7; day += 1) await app.db('putRecord', 'meals', meal(day));
  await app.reload();
  const reminder = page.getByText('Sichere deine Einträge.');
  await reminder.waitFor();
  await app.button('Später').click();
  await reminder.waitFor({ state: 'detached' });
  await app.reload();
  assert.equal(await reminder.count(), 0);
});

onBoth('a photo-only meal that was still waiting comes back as „Werte fehlen“, never as 0 kcal', async (app) => {
  const { page } = app;
  const waiting = meal(1, { at: new Date().toISOString(), source: 'photo', input: '', name: 'Foto', items: [], state: 'waiting' });
  const file = JSON.stringify({ app: 'food', version: 1, createdAt: waiting.at, meals: [waiting], dishes: [], prepared: [], profile: {} });
  await app.tab('Einstellungen');
  const chooser = page.waitForEvent('filechooser');
  await app.button('Sicherung wiederherstellen').click();
  await (await chooser).setFiles({ name: 'x.json', mimeType: 'application/json', buffer: Buffer.from(file) });
  await page.getByRole('dialog').getByRole('button', { name: 'Überschreiben' }).click();
  await page.getByText('Sicherung wiederhergestellt').waitFor();
  await app.tab('Heute');
  await app.meal('Foto').getByText('Werte fehlen').waitFor();
  assert.equal(await page.locator('#main').getByText(/^0( kcal|$)/).count(), 0);
  await app.meal('Foto').click();
  await app.settle();
  await app.button('Von Hand eintragen').waitFor();
});
