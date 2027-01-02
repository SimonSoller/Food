// When the later check is asked, with the faked Google: right after a quick estimate, on leaving, and how often.
import assert from 'node:assert/strict';
import {
  checkAnswer, KEY, mealAnswer, onBoth, seed, storedMeal, until, visibility,
} from './helpers.js';

const NOON = '2027-01-05T12:00:00+01:00';
const BREI = [['Zauberbrei', 200, 100, 5]];
const MORE = checkAnswer([1, [['Zauberbrei', 300, 100, 5]], 'mehr']);
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
const meals = (app) => app.db('getAll', 'meals');
const background = (app) => app.db('getValue', 'background');
const jobOf = async (app) => (await background(app))?.check ?? null;
const started = (app, n = 1) => until(() => app.google.starts.length >= n, `start ${n}`);
const numbered = (app) => until(async () => (await jobOf(app))?.requests.at(-1)?.id, 'the number');
const ended = (app) => until(async () => !(await jobOf(app)), 'the end of the job');
const review = (app) => app.page.getByRole('region', { name: 'Nachgeprüft' });
const estimated = (app, n = 1) => until(async () => (await meals(app)).filter((m) => m.state === 'estimated').length === n,
  `${n} estimates`);

async function enterPhoto(app) {
  const chooser = app.page.waitForEvent('filechooser');
  await app.button('Foto').click();
  await (await chooser).setFiles({ name: 'photo.png', mimeType: 'image/png', buffer: PNG });
  await app.button('Eintragen').click();
}

// The app is closed, Google gets done, and the app is opened again.
async function reopen(app, answer) {
  await numbered(app);
  app.google.starts.at(-1).entry.value = answer;
  await app.reload();
  await app.page.clock.fastForward('00:06');
  await ended(app);
}

onBoth('a meal entered at noon is checked at once; opened again the app shows the result', { ai: true, clock: NOON },
  async (app) => {
    const { google, page } = app;
    google.answers = [mealAnswer('Zauberbrei', BREI)];
    await app.enter('Zauberbrei');
    await estimated(app);
    await started(app);
    await reopen(app, MORE);
    await review(app).getByText('200 → 300 kcal. Mehr.').waitFor();

    const [made] = google.starts;
    assert.equal(google.starts.length, 1);
    assert.equal(made.model, 'gemini-helium');
    assert.equal(made.key, KEY);
    assert.ok(!made.url.includes(KEY) && !JSON.stringify(made.body).includes(KEY));
    assert.equal(made.headers['api-revision'], undefined);
    assert.equal(made.body.background, true);
    assert.match(made.body.input, /ref 1: Zauberbrei/);
    await until(() => google.drops.some((entry) => entry.id === made.id && entry.how === 'delete'), 'the drop');
    assert.equal((await app.db('getValue', 'counter')).helium, 1);
    await app.tab('Mehr');
    await app.unfoldKey();
    await page.getByText('Heute verbraucht: Flash-Lite 1 von 18, Hydrogen 0 von 12, Helium 1 von 12.').waitFor();
  });

onBoth('a photo meal is checked at once, with its picture, and the picture stays', { ai: true, clock: NOON },
  async (app) => {
    const { google, page } = app;
    google.answers = [mealAnswer('Zauberbrei', BREI)];
    await enterPhoto(app);
    await estimated(app);
    // No clock is moved: the 5 s are for edits.
    await started(app);
    assert.deepEqual(google.starts[0].body.input.map((part) => part.type), ['text', 'image']);
    await reopen(app, MORE);
    await review(app).getByText('200 → 300 kcal. Mehr.').waitFor();
    assert.equal((await app.db('getAll', 'photos')).length, 1);
  });

onBoth('meals entered while a check is under way go together in the next one', { ai: true, clock: NOON }, async (app) => {
  const { google, page } = app;
  google.answers = [mealAnswer('Zauberbrei', BREI), mealAnswer('Zaubersuppe', BREI), mealAnswer('Zauberkuchen', BREI)];
  google.background = [{}, {}];
  for (const [i, name] of ['Zauberbrei', 'Zaubersuppe', 'Zauberkuchen'].entries()) {
    await app.enter(name);
    await estimated(app, i + 1);
  }
  await numbered(app);
  assert.equal(google.starts.length, 1);
  assert.doesNotMatch(google.starts[0].body.input, /ref 2: /);
  google.starts[0].entry.value = MORE;
  await page.clock.fastForward('00:06');
  await page.clock.fastForward('00:06');
  await started(app, 2);
  await app.settle();
  assert.equal(google.starts.length, 2);
  assert.match(google.starts[1].body.input, /ref 2: /);
  assert.doesNotMatch(google.starts[1].body.input, /ref 3: |ref \d: Zauberbrei\n/);
});

onBoth('a correction made while the check is under way wins', { ai: true, clock: NOON }, async (app) => {
  const { google, page } = app;
  google.answers = [mealAnswer('Zauberbrei', [['Zauberrübe', 200, 100, 5]])];
  await app.enter('Zauberbrei');
  await estimated(app);
  await numbered(app);
  await app.meal('Zauberbrei').click();
  await app.settle();
  await page.getByRole('textbox', { name: 'Zauberrübe, Gramm' }).fill('250');
  await until(async () => (await meals(app))[0].byHand, 'by hand');
  google.starts[0].entry.value = checkAnswer([1, [['Zauberrübe', 400, 100, 5]], 'mehr']);
  await page.clock.fastForward('00:06');
  await ended(app);
  await page.clock.fastForward('00:10');
  await app.settle();
  assert.equal((await meals(app))[0].items[0].grams, 250);
  assert.equal(google.starts.length, 1);
});

onBoth('an estimate that arrives after the app was left is sent right then, once', { ai: true, clock: NOON },
  async (app) => {
    const { google, page } = app;
    const answer = google.gate();
    google.answers = [{ value: mealAnswer('Zauberbrei', BREI), after: answer.after }];
    await page.evaluate(() => {
      const fetch = window.fetch.bind(window);
      window.__keepalive = [];
      window.fetch = (url, init) => {
        if (String(url).endsWith('/interactions')) window.__keepalive.push(!!init.keepalive);
        return fetch(url, init);
      };
    });
    const late = google.gate();
    google.background = [{ startAfter: late.after }];
    await app.enter('Zauberbrei');
    await until(() => google.requests.length === 1, 'asked');
    await visibility(page, 'hidden');
    assert.equal(google.starts.length, 0);
    answer.open();
    await estimated(app);
    await started(app);
    await visibility(page, 'visible');
    await visibility(page, 'hidden');
    late.open();
    await numbered(app);
    await visibility(page, 'visible');
    await visibility(page, 'hidden');
    await page.clock.fastForward('11:00');
    assert.equal(google.starts.length, 1);
    assert.deepEqual(await page.evaluate(() => window.__keepalive), [true]);
    assert.equal(typeof google.starts[0].body.input, 'string');
  });

onBoth('left at once, a photo meal waits and is sent as soon as the app is back', { ai: true, clock: NOON },
  async (app) => {
    const { google, page } = app;
    const answer = google.gate();
    google.answers = [{ value: mealAnswer('Zauberbrei', BREI), after: answer.after }];
    await enterPhoto(app);
    await until(() => google.requests.length === 1, 'asked');
    await visibility(page, 'hidden');
    answer.open();
    await estimated(app);
    await app.settle();
    assert.equal(google.starts.length, 0);
    await visibility(page, 'visible');
    await started(app);
    // Without waiting for the 5 s.
    assert.ok(await page.evaluate((at) => Date.now() - at, (await background(app)).lastChange) < 5000);
    assert.deepEqual(google.starts[0].body.input.map((part) => part.type), ['text', 'image']);
  });

onBoth('the eleventh check of a day waits, but goes in the last 2 hours before the reset', {
  clock: '2027-01-06T06:58:00+01:00',
}, async (app) => {
  const { google, page } = app;
  const checks = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((i) => Date.parse(`2027-01-05T${10 + i}:00:00+01:00`));
  await seed(app, [storedMeal('m1', 'Brei', BREI)],
    { background: { check: null, ideas: null, checks, lastIdeas: null, lastChange: null, gone: [] } });
  await page.clock.fastForward('00:30');
  await visibility(page, 'visible');
  await app.settle();
  assert.equal(google.starts.length, 0);
  await page.clock.fastForward('02:00'); // the reset is at 9:00
  await visibility(page, 'visible');
  await started(app);
  assert.equal((await background(app)).checks.length, 11);
});

// 100 g of two pieces, seen in the picture: the table would say 350 g each.
const PIZZA = (fields) => ({
  name: 'Pizza Margherita', grams: 100, count: 2, unit: 'Stück', kcal100: 250, protein100: 10, carbs100: 30, fat100: 9,
  ...fields,
});

onBoth('pieces seen in a photo keep their grams, also when the check counts one more', { ai: true, clock: NOON },
  async (app) => {
    const { google } = app;
    google.answers = [{ name: 'Pizza', assumption: '', items: [PIZZA({ seen: true })] }];
    await enterPhoto(app);
    await estimated(app);
    const [before] = (await meals(app))[0].items;
    assert.deepEqual([before.grams, before.count, before.seen, before.assumed], [100, 2, true, false]);
    await numbered(app);
    google.starts[0].entry.value = { checks: [{ ref: 1, name: 'Pizza', reason: 'ein Stück mehr', items: [
      PIZZA({ grams: 900, count: 3 })] }] };
    await app.page.clock.fastForward('00:06');
    await ended(app);
    const [after] = (await meals(app))[0].items;
    assert.deepEqual([after.grams, after.count, after.seen], [150, 3, true]);
  });

onBoth('a meal the answer leaves out is not sent again for an hour', { clock: NOON }, async (app) => {
  const { google, page } = app;
  google.background = [{ value: MORE }, {}];
  await seed(app, [
    storedMeal('m1', 'Brei', BREI),
    storedMeal('m2', 'Suppe', BREI, { at: '2027-01-05T11:00:00+01:00' }),
  ]);
  await numbered(app);
  await page.clock.fastForward('00:06');
  await ended(app);
  await page.clock.fastForward('10:00');
  await app.reload();
  await visibility(page, 'visible');
  await app.settle();
  assert.equal(google.starts.length, 1);
  await page.clock.fastForward('55:00');
  await visibility(page, 'visible');
  await started(app, 2);
  assert.match(google.starts[1].body.input, /ref 1: Suppe/);
  assert.doesNotMatch(google.starts[1].body.input, /Brei/);
});

onBoth('unusable answers do not loop', { clock: NOON }, async (app) => {
  const { google, page } = app;
  google.background = [{ value: { checks: [] } }];
  await seed(app, [storedMeal('m1', 'Brei', BREI)]);
  await numbered(app);
  await page.clock.fastForward('00:06'); // the first model
  await ended(app); // only Helium checks
  await page.clock.fastForward('05:00');
  await app.reload();
  await visibility(page, 'visible');
  await page.clock.fastForward('05:00');
  assert.equal(google.starts.length, 1);
  assert.equal(await jobOf(app), null);
});

onBoth('a meal of which nothing can be sent starts no job after job', { clock: NOON }, async (app) => {
  const { google, page } = app;
  await seed(app, [storedMeal('m1', 'Brei', [], { photo: 'gone' })]);
  await until(async () => (await background(app)).tried?.length === 1, 'marked');
  await page.clock.fastForward('05:00');
  assert.equal(await jobOf(app), null);
  assert.equal(google.starts.length, 0);
  assert.deepEqual((await background(app)).checks, []);
});
