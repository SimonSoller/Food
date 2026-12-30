// „Sprechen“ for what is there, waiting offline, and what becomes of a recording that brought nothing.
import assert from 'node:assert/strict';
import { mealAnswer, onBoth, until } from './helpers.js';
import { assertWav, speak, stored, watchMicrophone } from './voice-helpers.js';

const SOUP = { said: 'ein Teller Linsensuppe', ...mealAnswer('Linsensuppe', [['Linsensuppe', 350, 80, 5]]) };

async function fridge(app) {
  await app.db('putValue', 'intro', 'done');
  await watchMicrophone(app);
  await app.tab('Essen');
}

onBoth('what is there, spoken: the words come as tags and the recording is not kept', { ai: true }, async (app) => {
  const { google, page } = app;
  await fridge(app);
  google.answers = [{ found: ['Eier', 'Feta'] }];
  await page.getByRole('textbox', { name: 'Was ist da?' }).fill('Lauch');
  await speak(app);
  await app.button('Fertig').click();
  for (const name of ['Lauch', 'Eier', 'Feta']) await app.button(`${name} entfernen`).waitFor();
  assertWav(google.requests[0]);
  assert.deepEqual(await stored(app, 'photos'), []);
});

onBoth('offline, a picture and two recordings wait together in one record', { ai: true }, async (app) => {
  const { google, page, context } = app;
  await fridge(app);
  google.answers = [{ found: ['Eier'] }];
  await context.setOffline(true);
  const chooser = page.waitForEvent('filechooser');
  await app.button('Foto').click();
  const picture = await page.evaluate(() => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 40, height: 30 });
    canvas.getContext('2d').fillRect(0, 0, 20, 30);
    return canvas.toDataURL('image/jpeg').split(',')[1];
  });
  await (await chooser).setFiles({ name: 'f.jpg', mimeType: 'image/jpeg', buffer: Buffer.from(picture, 'base64') });
  await page.getByText('Wartet auf Netz.').waitFor();
  const seconds = [];
  for (let i = 0; i < 2; i += 1) {
    await speak(app);
    await app.button('Fertig').click();
    await until(async () => {
      const [record, ...others] = await stored(app, 'photos');
      const length = record?.audio?.length ?? 0;
      if (others.length || length <= (seconds.at(-1) ?? 0)) return false;
      seconds.push(length);
      return record.images.length === 1;
    }, 'the recording to join');
  }
  await context.setOffline(false);
  await app.button('Eier entfernen').waitFor();
  const parts = google.requests[0].body.contents[0].parts;
  assert.deepEqual(parts.slice(1).map((part) => part.inlineData.mimeType), ['image/jpeg', 'audio/wav']);
  assert.ok(assertWav(google.requests[0]) > 1.5);
  assert.deepEqual(await stored(app, 'photos'), []);
});

onBoth('a meal waits for the network, and can be deleted and brought back meanwhile', { ai: true }, async (app) => {
  const { google, page, context } = app;
  await watchMicrophone(app);
  google.answers = [SOUP];
  await context.setOffline(true);
  await speak(app);
  await app.button('Fertig').click();
  await app.button('Eintragen').click();
  await app.meal('Aufnahme').getByText('wartet auf Netz').waitFor();
  await app.meal('Aufnahme').click();
  await app.settle();
  await app.button('Löschen').click();
  await app.heading('Heute').waitFor();
  await until(async () => !(await stored(app, 'photos')).length, 'the recording to go');
  await app.button('Rückgängig').click();
  await app.meal('Aufnahme').waitFor();
  assert.equal((await stored(app, 'photos'))[0].audio.length > 1000, true);
  assert.equal(google.requests.length, 0);
  await context.setOffline(false);
  await app.meal('Linsensuppe').waitFor();
  assert.deepEqual(await stored(app, 'photos'), []);
  assert.equal(await page.getByRole('img').count(), 0);
});
