// „Sprechen“: from the tap to the estimated meal and to what is there.
import assert from 'node:assert/strict';
import { mealAnswer, onBoth, until, visibility } from './helpers.js';
import { assertWav, microphoneOff, sleep, speak, stored, watchMicrophone } from './voice-helpers.js';

const SOUP = { said: 'ein Teller Linsensuppe und ein Brötchen', ...mealAnswer('Linsensuppe mit Brötchen',
  [['Linsensuppe', 350, 80, 5], ['Brötchen', 60, 270, 9]]) };
const field = (app) => app.page.getByRole('textbox', { name: 'Was hast du gegessen?' });

onBoth('spoken and typed: in the list at once, then what was said is kept and the recording is gone', { ai: true }, async (app) => {
  const { google, page } = app;
  await watchMicrophone(app);
  const gate = google.gate();
  google.answers = [{ after: gate.after, value: SOUP }];
  await field(app).fill('mit Schmand');
  await speak(app);
  await page.getByText(/^0:0[1-9]$/).waitFor();
  await app.button('Fertig').click();
  await app.button('Eintragen').click();
  await app.meal('mit Schmand').getByText('wird geschätzt …').waitFor();
  await microphoneOff(app);
  await until(() => google.requests.length === 1, 'the request');
  assert.ok(assertWav(google.requests[0]) > 0.5);
  assert.equal(await field(app).inputValue(), '');
  const [waiting] = await stored(app, 'photos');
  assert.deepEqual([waiting.images, typeof waiting.audio], [[], 'string']);
  gate.open();
  await app.meal('Linsensuppe mit Brötchen').getByText(/kcal/).waitFor();
  const [meal] = await stored(app, 'meals');
  assert.deepEqual([meal.source, meal.input, meal.photo, meal.state],
    ['voice', `mit Schmand ${SOUP.said}`, null, 'estimated']);
  assert.deepEqual(await stored(app, 'photos'), []);
  await app.meal('Linsensuppe mit Brötchen').click();
  await page.getByText(`Verstanden: mit Schmand ${SOUP.said}`).waitFor();
  assert.equal(await page.getByRole('img').count(), 0);
});

onBoth('cancelled, too short, or without the AI: nothing is kept or sent', { ai: true }, async (app) => {
  const { google, page } = app;
  await watchMicrophone(app);
  await speak(app, 300);
  await app.button('Abbrechen').click();
  await microphoneOff(app);
  await app.button('Sprechen').click();
  await app.button('Fertig').click();
  await page.getByText(/Das war zu kurz/).waitFor();
  await microphoneOff(app);
  assert.deepEqual([await stored(app, 'meals'), await stored(app, 'photos'), google.requests.length], [[], [], 0]);
  await app.db('putValue', 'ai', { on: false, key: '' });
  await app.reload();
  await app.button('Sprechen').click();
  await page.getByText('Sprechen geht mit KI. Einschalten kannst du sie unter „Mehr“.').waitFor();
  assert.equal(await page.evaluate(() => window.__streams.length), 0);
  assert.deepEqual(await stored(app, 'meals'), []);
});

onBoth('leaving the screen or the app holds the recording, with the microphone off', { ai: true }, async (app) => {
  const { google, page } = app;
  await watchMicrophone(app);
  google.answers = [SOUP];
  await speak(app);
  await app.tab('Verlauf');
  await microphoneOff(app);
  await page.getByText(/Aufnahme angehalten\. Sie wartet/).waitFor();
  await app.tab('Heute');
  await page.getByText('Aufnahme angehalten', { exact: true }).waitFor();
  await visibility(page, 'hidden');
  await visibility(page, 'visible');
  await sleep(200);
  assert.equal(google.requests.length, 0);
  await app.button('Fertig').click();
  await app.button('Eintragen').click();
  await app.meal('Linsensuppe mit Brötchen').waitFor();
  assertWav(google.requests[0]);

  await speak(app);
  await visibility(page, 'hidden');
  await microphoneOff(app);
  await visibility(page, 'visible');
  await page.getByText('Aufnahme angehalten', { exact: true }).waitFor();
  // The microphone taken away: the same.
  await app.button('Abbrechen').click();
  await speak(app);
  await page.evaluate(() => window.__streams.at(-1).getTracks().forEach((track) => {
    track.stop();
    track.dispatchEvent(new Event('ended'));
  }));
  await page.getByText('Die Aufnahme ist abgebrochen.').waitFor();
  await app.button('Fertig').waitFor();
  assert.equal(google.requests.length, 1);
});

onBoth('after 60 seconds it stops by itself and is kept for „Eintragen“', { ai: true, clock: '2027-01-05T12:00:00+01:00' }, async (app) => {
  const { google, page } = app;
  await watchMicrophone(app);
  google.answers = [SOUP];
  await speak(app);
  await page.clock.fastForward('00:59');
  await app.page.getByRole('button', { name: 'Aufnahme entfernen' }).waitFor();
  assert.equal(google.requests.length, 0);
  await app.button('Eintragen').click();
  await app.meal('Linsensuppe mit Brötchen').waitFor();
  await microphoneOff(app);
  assertWav(google.requests[0]);
});
