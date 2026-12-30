// What can go wrong with the microphone, and the look of the buttons on narrow screens.
import assert from 'node:assert/strict';
import { cutOff, mealAnswer, onBoth } from './helpers.js';
import { assertWav, microphoneOff, speak, stored, watchMicrophone } from './voice-helpers.js';

const SOUP = { said: 'ein Teller Linsensuppe', ...mealAnswer('Linsensuppe', [['Linsensuppe', 350, 80, 5]]) };

onBoth('refused, missing or busy: said in words, and the button stays', { ai: true }, async (app) => {
  const { page } = app;
  const set = (name) => page.evaluate((error) => {
    navigator.mediaDevices.getUserMedia = () => Promise.reject(new DOMException('invented', error));
  }, name);
  await set('NotAllowedError');
  await app.button('Sprechen').click();
  await page.getByRole('dialog').getByText(/Mikrofontaste der Tastatur/).waitFor();
  await app.button('Schließen').click();
  for (const [name, text] of [['NotFoundError', 'Ich finde kein Mikrofon.'],
    ['NotReadableError', 'Das Mikrofon benutzt gerade eine andere App.'], ['UnknownError', 'Die Aufnahme hat nicht geklappt.']]) {
    await set(name);
    await app.button('Sprechen').click();
    await page.getByText(text).waitFor();
    await app.button('Sprechen').waitFor();
  }
  assert.deepEqual(await stored(app, 'meals'), []);
});

onBoth('a microphone that never answers can be given up, and one that answers late is switched off', { ai: true }, async (app) => {
  const { page } = app;
  await watchMicrophone(app);
  await page.evaluate(() => {
    const real = navigator.mediaDevices.getUserMedia;
    navigator.mediaDevices.getUserMedia = (wanted) => new Promise((done) => {
      window.__answer = () => real(wanted).then(done);
    });
  });
  await app.button('Sprechen').click();
  await page.getByText('Warte auf das Mikrofon …').waitFor();
  assert.equal(await app.button('Fertig').count(), 0);
  await app.button('Abbrechen').click();
  await app.button('Sprechen').click();
  await app.tab('Verlauf');
  await app.tab('Heute');
  await app.button('Sprechen').waitFor();
  await page.evaluate(() => window.__answer());
  await page.waitForFunction(() => window.__streams.length === 1);
  await microphoneOff(app);
  await app.button('Sprechen').waitFor();
});

onBoth('silence is not sent', { ai: true }, async (app) => {
  const { page, google } = app;
  await page.evaluate(() => {
    navigator.mediaDevices.getUserMedia = async () => {
      const context = new AudioContext();
      const out = context.createMediaStreamDestination();
      const source = context.createConstantSource();
      source.offset.value = 0;
      source.connect(out);
      source.start();
      await context.resume();
      return out.stream;
    };
  });
  await speak(app, 900);
  await app.button('Fertig').click();
  await page.getByText(/Ich habe nichts gehört/).waitFor();
  assert.deepEqual([await stored(app, 'meals'), google.requests.length], [[], 0]);
});

onBoth('a phone that cannot record shows no button', { ai: true }, async (app) => {
  await app.context.addInitScript(() => { delete window.MediaRecorder; });
  await app.reload();
  await app.button('Foto').waitFor();
  assert.equal(await app.button('Sprechen').count(), 0);
});

onBoth('the buttons fit at 320 and 390 px, with large text, light and dark', { ai: true }, async (app) => {
  const { page } = app;
  await app.db('putValue', 'intro', 'done');
  await watchMicrophone(app);
  for (const tab of ['Heute', 'Essen']) {
    await app.tab(tab);
    for (const recording of [false, true]) {
      if (recording) await speak(app, 0);
      for (const [width, size, look] of [[320, '100%', 'dark'], [320, '150%', 'light'], [390, '100%', 'light'],
        [390, '150%', 'dark']]) {
        await page.setViewportSize({ width, height: 700 });
        await page.evaluate(([font, theme]) => {
          document.documentElement.style.setProperty('font-size', font);
          document.documentElement.dataset.look = theme;
        }, [size, look]);
        assert.deepEqual(await cutOff(page), [], `${tab} ${width} ${size} recording: ${recording}`);
      }
      if (recording) await app.button('Abbrechen').click();
    }
  }
});

onBoth('no food understood: said so, and the recording can be tried again', { ai: true }, async (app) => {
  const { google, page } = app;
  await watchMicrophone(app);
  google.answers = [{ said: '', ...mealAnswer('', []) }, SOUP];
  await speak(app);
  await app.button('Fertig').click();
  await app.button('Eintragen').click();
  await page.getByText('Darin habe ich kein Essen erkannt.').waitFor();
  await app.meal('Aufnahme').getByText('Werte fehlen').waitFor();
  assert.equal((await stored(app, 'photos')).length, 1);
  await app.meal('Aufnahme').click();
  await app.settle();
  await app.button('Jetzt schätzen').click();
  await page.getByRole('region', { name: 'Summe' }).waitFor();
  assertWav(google.requests[1]);
  assert.deepEqual(await stored(app, 'photos'), []);
});
