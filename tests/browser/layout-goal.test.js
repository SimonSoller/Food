// The goal and its data at 320 and 390 px, in both looks: nothing is cut.
import assert from 'node:assert/strict';
import { cutOff, onBoth } from './helpers.js';

const NOON = '2027-01-05T12:00:00+01:00';
const BODY = { sex: 'f', born: 1987, height: 170, weight: 65, work: 'mixed', sport: 'none' };

onBoth('nothing of the goal and its data is cut at 320 and 390 px, dark and light', { clock: NOON }, async (app) => {
  const { page } = app;
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await app.db('putValue', 'profile', { body: { ...BODY, weight: 120, sport: 'more' }, goal: { protein: 100000 } });
  await app.reload();
  await app.tab('Einstellungen');
  await page.getByText('So wird gerechnet').click();
  const fine = async (where) => assert.deepEqual(await cutOff(page), [], where);
  for (const width of [320, 390]) {
    await page.setViewportSize({ width, height: 700 });
    for (const look of ['dark', 'light']) {
      await page.evaluate((value) => window.appearance.set('look', value), look);
      await fine(`${width} ${look} settings`);
      await app.button('Meine Angaben').click();
      await app.heading('Meine Angaben').waitFor();
      await fine(`${width} ${look} data`);
      await app.settle();
      await app.tabButton('Einstellungen').click();
      await app.heading('Einstellungen').waitFor();
      await app.settle();
    }
  }
});
