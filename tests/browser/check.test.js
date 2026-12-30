// The later check with the faked Google: in the evening, over closing the app, and what it changes or leaves alone.
import assert from 'node:assert/strict';
import {
  checkAnswer, cutOff, EVENING, KEY, mealAnswer, onBoth, seed, storedMeal, until, visibility,
} from './helpers.js';

const BREI = [['Zauberbrei', 200, 100, 5]];
const meals = (app) => app.db('getAll', 'meals');
const mealOf = async (app, id) => (await meals(app)).find((meal) => meal.id === id);
const jobOf = async (app) => (await app.db('getValue', 'background')).check;
const review = (app) => app.page.getByRole('region', { name: 'Nachgeprüft' });
// The first look comes 5 s after the start.
const look = async (app) => {
  await app.page.clock.fastForward('00:06');
};
const started = (app, n = 1) => until(() => app.google.starts.length >= n, `start ${n}`);
const taken = async (app) => {
  await started(app);
  await until(async () => (await jobOf(app))?.requests.at(-1)?.id, 'the number');
};

onBoth('after 19:00 the day is checked once nothing changed for 10 minutes; a small change is silent', {
  ai: true, clock: EVENING,
}, async (app) => {
  const { google, page } = app;
  google.answers = [mealAnswer('Zauberbrei', BREI)];
  google.background = [{ value: checkAnswer([1, [['Zauberbrei', 210, 100, 5]], 'etwas mehr']) }];
  await app.enter('Zauberbrei');
  await app.meal('Zauberbrei').getByText('200 kcal').waitFor();
  await page.clock.fastForward('09:00');
  assert.equal(google.starts.length, 0);
  await page.clock.fastForward('01:05');
  await taken(app);
  await look(app);
  await app.meal('Zauberbrei').getByText('210 kcal').waitFor();
  assert.equal((await meals(app))[0].state, 'checked');
  assert.equal(await review(app).count(), 0);

  const [made] = google.starts;
  assert.equal(made.model, 'gemini-helium');
  assert.equal(made.key, KEY);
  assert.ok(!made.url.includes(KEY) && !JSON.stringify(made.body).includes(KEY));
  assert.equal(made.headers['api-revision'], undefined);
  assert.equal(made.body.background, true);
  assert.match(made.body.input, /ref 1: Zauberbrei/);
  await until(() => google.drops.some((entry) => entry.id === made.id && entry.how === 'delete'), 'the drop');
  assert.equal((await app.db('getValue', 'counter')).helium, 1);
  await app.tab('Einstellungen');
  await page.getByText('Heute im Hintergrund: Helium 1 von 12, Hydrogen 0 von 12.').waitFor();
});

onBoth('visible changes are shown with the reason, can be taken back or kept, and the pictures go', {
  clock: EVENING,
}, async (app) => {
  const { google, page } = app;
  await app.db('putRecord', 'photos', { id: 'f1', at: Date.parse(EVENING), images: ['aW1hZ2U='] });
  google.background = [{ value: checkAnswer(
    [1, [['Zauberbrei', 300, 100, 5]], 'mehr Öl angenommen'],
    [2, [['Zaubersuppe', 500, 100, 5]], 'größere Schüssel'],
  ) }];
  await seed(app, [
    storedMeal('m1', 'Brei', BREI),
    storedMeal('m2', 'Suppe', [['Zaubersuppe', 300, 100]], { at: '2027-01-04T19:00:00+01:00', photo: 'f1' }),
  ]);
  await taken(app);
  assert.deepEqual(google.starts[0].body.input.map((part) => part.type), ['text', 'image']);
  assert.match(google.starts[0].body.input[0].text, /ref 2: Suppe\nAngabe: suppe\nBilder: Bild 1/);
  await look(app);
  // Two: a row each with the values, everything else is in the meal.
  await review(app).getByText('200 → 300 kcal', { exact: true }).waitFor();
  await review(app).getByText('Gestern: 300 → 500 kcal', { exact: true }).waitFor();
  assert.equal(await review(app).getByRole('button', { name: 'Passt', exact: true }).count(), 0);
  await until(async () => (await app.db('getAll', 'photos')).length === 0, 'no pictures');
  await page.setViewportSize({ width: 320, height: 640 });
  assert.deepEqual(await cutOff(page), []);

  await review(app).getByRole('button', { name: /^Brei/ }).click();
  await app.settle();
  await review(app).getByText('200 → 300 kcal. Mehr Öl angenommen.').waitFor();
  await app.button('Rückgängig').click();
  await until(async () => !(await mealOf(app, 'm1')).review, 'undone');
  const brei = await mealOf(app, 'm1');
  assert.deepEqual([brei.items[0].grams, brei.byHand, brei.state], [200, true, 'checked']);
  await app.tabButton('Heute').click();
  await app.heading('Heute').waitFor();
  // One alone says why and can be answered there.
  await review(app).getByText('Nachgeprüft: Suppe').waitFor();
  await review(app).getByText('Gestern: 300 → 500 kcal. Größere Schüssel.').waitFor();
  await app.settle();
  await app.button('Passt').click();
  await until(async () => !(await mealOf(app, 'm2')).review, 'kept');
  assert.equal((await mealOf(app, 'm2')).items[0].grams, 500);
  assert.equal(await review(app).count(), 0);
});

onBoth('many reviews stay low, unfold, and can all be kept and brought back', async (app) => {
  const { page } = app;
  const reviewed = (n) => storedMeal(`m${n}`, `Brei ${n}`, [['Zauberbrei', 300, 100]], {
    at: new Date(Date.now() - n * 1000).toISOString(), state: 'checked',
    review: { before: { name: `Brei ${n}`, items: storedMeal('x', 'x', BREI).items, portion: 1 }, reason: 'mehr' },
  });
  const rows = () => review(app).locator('.review-row').count();
  const hints = async () => (await meals(app)).filter((meal) => meal.review).length;
  const fieldVisible = async () => {
    const field = await page.getByRole('textbox', { name: 'Was hast du gegessen?' }).boundingBox();
    const bar = await page.getByRole('navigation', { name: 'Bereiche' }).boundingBox();
    return field.y + field.height <= bar.y;
  };
  await page.setViewportSize({ width: 390, height: 844 });
  for (const n of [1, 2, 3]) await app.db('putRecord', 'meals', reviewed(n));
  await app.reload();
  assert.equal(await rows(), 3);
  assert.ok(await fieldVisible(), 'the field is on the first screen');

  for (const n of [4, 5]) await app.db('putRecord', 'meals', reviewed(n));
  await app.reload();
  assert.equal(await rows(), 3);
  await app.button('und 2 weitere').click();
  assert.equal(await rows(), 5);
  await app.button('Alles passt').click();
  await until(async () => (await hints()) === 0, 'all kept');
  assert.equal(await review(app).count(), 0);
  await app.button('Rückgängig').click();
  await until(async () => (await hints()) === 5, 'the hints back');
  assert.equal(await review(app).count(), 1);
});

onBoth('closing the app between start and answer: the answer arrives at the next start', { clock: EVENING },
  async (app) => {
    const { google } = app;
    await seed(app, [storedMeal('m1', 'Brei', BREI)]);
    await taken(app);
    await app.reload();
    google.starts[0].entry.value = checkAnswer([1, [['Zauberbrei', 300, 100, 5]], 'mehr']);
    await look(app);
    await review(app).getByText('200 → 300 kcal. Mehr.').waitFor();
    assert.equal(google.starts.length, 1);
    assert.equal((await app.db('getValue', 'counter')).helium, 1);
    // The hint is in the meal too.
    await review(app).getByRole('button', { name: 'Nachgeprüft: Brei' }).click();
    await app.settle();
    await app.page.getByRole('textbox', { name: 'Name' }).fill('Mein Brei');
    // A name given by hand stays when the values are taken back.
    await app.button('Rückgängig').click();
    await until(async () => !(await mealOf(app, 'm1')).review, 'undone');
    const brei = await mealOf(app, 'm1');
    assert.deepEqual([brei.name, brei.items[0].grams], ['Mein Brei', 200]);
  });

onBoth('a meal changed or deleted while it is checked stays as it is', { clock: EVENING }, async (app) => {
  const { google, page } = app;
  await seed(app, [
    storedMeal('m1', 'Brei', BREI),
    storedMeal('m2', 'Suppe', BREI, { at: '2027-01-05T11:00:00+01:00' }),
  ]);
  await taken(app);
  await app.meal('Brei').click();
  await app.settle();
  await page.getByRole('radio', { name: '2', exact: true }).click();
  await app.tabButton('Heute').click();
  await app.heading('Heute').waitFor();
  await app.settle();
  await app.meal('Suppe').click();
  await app.settle();
  await app.button('Löschen').click();
  await app.heading('Heute').waitFor();
  google.starts[0].entry.value = checkAnswer([1, [['Zauberbrei', 900, 100, 5]], 'mehr'], [2, BREI, '']);
  await look(app);
  await until(async () => !(await jobOf(app)), 'the end of the job');
  assert.deepEqual((await meals(app)).map((meal) => [meal.id, meal.portion, meal.items[0].grams]), [['m1', 2, 200]]);
  assert.equal(await review(app).count(), 0);
});

onBoth('leaving in the evening sends once, with keepalive and without the pictures', { clock: EVENING },
  async (app) => {
    const { google, page } = app;
    google.answers = [mealAnswer('Zauberbrei', BREI)];
    await app.db('putRecord', 'photos', { id: 'f1', at: Date.parse(EVENING), images: ['aW1hZ2U='] });
    const late = google.gate();
    google.background = [{ startAfter: late.after }];
    await seed(app, [storedMeal('m2', 'Fotosuppe', BREI, { photo: 'f1' })],
      { background: { check: null, ideas: null, checks: [], lastIdeas: null, lastChange: Date.parse(EVENING) } });
    await app.enter('Zauberbrei');
    await app.meal('Zauberbrei').getByText('200 kcal').waitFor();
    assert.equal(google.starts.length, 0);
    await page.evaluate(() => {
      const fetch = window.fetch.bind(window);
      window.__keepalive = [];
      window.fetch = (url, init) => {
        if (String(url).endsWith('/interactions')) window.__keepalive.push(!!init.keepalive);
        return fetch(url, init);
      };
    });
    await visibility(page, 'hidden');
    await started(app);
    await visibility(page, 'visible');
    await visibility(page, 'hidden');
    late.open();
    await taken(app);
    await visibility(page, 'visible');
    await visibility(page, 'hidden');
    await page.clock.fastForward('11:00');
    assert.equal(google.starts.length, 1);
    assert.deepEqual(await page.evaluate(() => window.__keepalive), [true]);
    assert.equal(typeof google.starts[0].body.input, 'string');
    assert.ok(!google.starts[0].body.input.includes('Fotosuppe'));
  });

onBoth('no third check of a day, and in the morning one of earlier days only', { clock: EVENING }, async (app) => {
  const { google, page } = app;
  const at = Date.parse(EVENING);
  await seed(app, [storedMeal('m1', 'Brei', BREI)],
    { background: { check: null, ideas: null, checks: [at - 3600000, at - 60000], lastIdeas: null, lastChange: null } });
  await page.clock.fastForward('30:00');
  assert.equal(google.starts.length, 0);
  // 7:00 is still the same day at Google, after 9:00 a new one begins.
  await page.clock.fastForward('14:00:00');
  await visibility(page, 'visible');
  await started(app);
  assert.match(google.starts[0].body.input, /ref 1: Brei/);
});
