// Ideas fetched in the background, with the faked Google: once a day, never with what is not eaten, never too late.
import assert from 'node:assert/strict';
import { EVENING, onBoth, seed, until, visibility } from './helpers.js';

const NOON = '2027-01-05T12:00:00+01:00';
const dish = (name, part) => ({
  name, why: 'Passt gut dazu.', minutes: 15, reheats: true, steps: ['Alles anbraten.'],
  items: [{ name: part, grams: 150, kcal100: 120, protein100: 8, carbs100: 10, fat100: 4 }],
});
const ANSWER = { dishes: [dish('Zauberpfanne', 'Zaubergemüse'), dish('Nusspfanne', 'Walnüsse')] };
const PROFILE = { profile: { intolerances: ['Nüsse'], dislikes: ['Pilze'] }, intro: 'done' };
const dishes = (app) => app.db('getAll', 'dishes');
const jobOf = async (app) => (await app.db('getValue', 'background'))?.ideas ?? null;
const started = (app, n) => until(() => app.google.starts.length >= n, `start ${n}`);
const numbered = (app) => until(async () => (await jobOf(app))?.requests[0]?.id, 'the number');

onBoth('not before the profile start', { ai: true, clock: NOON }, async (app) => {
  await app.page.clock.fastForward('05:00');
  await visibility(app.page, 'visible');
  await app.page.clock.fastForward('05:00');
  assert.equal(app.google.starts.length, 0);
});

onBoth('once a day; what is not eaten never appears', { clock: NOON }, async (app) => {
  const { google, page } = app;
  google.background = [{ value: ANSWER }];
  await seed(app, [], PROFILE);
  await started(app, 1);
  await numbered(app);
  await page.clock.fastForward('00:06');
  await until(async () => (await dishes(app)).length > 0 && !(await jobOf(app)), 'the ideas');
  assert.deepEqual((await dishes(app)).map((d) => [d.name, d.origin]), [['Zauberpfanne', 'idea']]);
  const [made] = google.starts;
  assert.equal(made.model, 'gemini-helium');
  assert.match(made.body.input, /Nicht verwenden: Pilze; Nüsse/);
  assert.match(made.body.input, /Schlage 8 /);
  assert.equal(google.requests.length, 0);
  await app.tab('Vorschläge');
  await page.getByRole('article', { name: 'Zauberpfanne' }).waitFor();
  assert.equal(await page.getByText('Nusspfanne').count(), 0);

  await app.reload();
  await page.clock.fastForward('03:00:00');
  await visibility(page, 'visible');
  assert.equal(google.starts.length, 1);
  await page.clock.fastForward('21:00:00');
  await visibility(page, 'visible');
  await started(app, 2);
});

onBoth('ideas arriving while „Vorschläge“ is open leave the cards where they are', { clock: NOON }, async (app) => {
  const { google, page } = app;
  await seed(app, [], PROFILE);
  await started(app, 1);
  await numbered(app);
  await app.tab('Vorschläge');
  const names = () => page.locator('.suggestion strong').allInnerTexts();
  const before = await names();
  assert.equal(before.length, 3);
  google.starts[0].entry.value = ANSWER;
  await page.clock.fastForward('00:06');
  await until(async () => (await dishes(app)).length > 0 && !(await jobOf(app)), 'the ideas');
  await app.settle();
  assert.deepEqual(await names(), before);
  // The next visit sorts anew.
  await app.tab('Heute');
  await app.tab('Vorschläge');
  await page.getByRole('article', { name: 'Zauberpfanne' }).waitFor();
});

onBoth('ideas that come after „Alles löschen“ bring nothing back', { clock: NOON }, async (app) => {
  const { google, page } = app;
  const gate = google.gate();
  google.background = [{ startAfter: gate.after, value: ANSWER }];
  await seed(app, [], PROFILE);
  await started(app, 1);
  await app.tab('Einstellungen');
  await app.button('Alles löschen').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Alles löschen' }).click();
  await page.getByText('Alles gelöscht').waitFor();
  gate.open();
  await until(() => google.drops.some((d) => d.how === 'delete'), 'the drop');
  await page.clock.fastForward('05:00');
  assert.deepEqual(await dishes(app), []);
  assert.equal(await jobOf(app), null);
  assert.equal(google.looks.length, 0);
  // When it was asked stays, like the count.
  assert.ok((await app.db('getValue', 'background')).lastIdeas);
});

onBoth('in the evening both jobs run beside a quick estimate, which does not wait for them', { clock: EVENING },
  async (app) => {
    const { google } = app;
    google.background = [{ startAfter: new Promise(() => {}) }];
    await seed(app, [], PROFILE);
    await started(app, 1);
    await app.enter('Zauberbrei');
    await app.meal('Testgericht').getByText('200 kcal').waitFor();
  });
