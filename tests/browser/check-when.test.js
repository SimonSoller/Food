// When the later check is asked, with the faked Google: soon after entering, on leaving, and how often.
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

onBoth('a meal entered at noon is checked 5 s later; opened again the app shows the result', { ai: true, clock: NOON },
  async (app) => {
    const { google, page } = app;
    google.answers = [mealAnswer('Zauberbrei', BREI)];
    await app.enter('Zauberbrei');
    await estimated(app);
    await page.clock.fastForward('00:03');
    assert.equal(google.starts.length, 0);
    await page.clock.fastForward('00:03');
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
    await page.getByText('Heute im Hintergrund: Helium 1 von 12, Hydrogen 0 von 12.').waitFor();
  });

onBoth('a photo meal is checked with its picture, and the picture goes with the answer', { ai: true, clock: NOON },
  async (app) => {
    const { google, page } = app;
    google.answers = [mealAnswer('Zauberbrei', BREI)];
    await enterPhoto(app);
    await estimated(app);
    await page.clock.fastForward('00:06');
    await started(app);
    assert.deepEqual(google.starts[0].body.input.map((part) => part.type), ['text', 'image']);
    await reopen(app, MORE);
    await review(app).getByText('200 → 300 kcal. Mehr.').waitFor();
    await until(async () => (await app.db('getAll', 'photos')).length === 0, 'no picture');
  });

onBoth('three meals in a row go together', { ai: true, clock: NOON }, async (app) => {
  const { google, page } = app;
  google.answers = [mealAnswer('Zauberbrei', BREI), mealAnswer('Zaubersuppe', BREI), mealAnswer('Zauberkuchen', BREI)];
  for (const [i, name] of ['Zauberbrei', 'Zaubersuppe', 'Zauberkuchen'].entries()) {
    await app.enter(name);
    await estimated(app, i + 1);
    await page.clock.fastForward('00:02');
  }
  await page.clock.fastForward('00:06');
  await started(app);
  await numbered(app);
  assert.equal(google.starts.length, 1);
  for (const ref of [1, 2, 3]) assert.ok(google.starts[0].body.input.includes(`ref ${ref}: `));
});

onBoth('a correction made at once is not checked', { ai: true, clock: NOON }, async (app) => {
  const { google, page } = app;
  google.answers = [mealAnswer('Zauberbrei', [['Zauberrübe', 200, 100, 5]])];
  await app.enter('Zauberbrei');
  await estimated(app);
  await app.meal('Zauberbrei').click();
  await app.settle();
  await page.getByRole('textbox', { name: 'Zauberrübe, Gramm' }).fill('250');
  await until(async () => (await meals(app))[0].byHand, 'by hand');
  await page.clock.fastForward('00:10');
  await app.settle();
  assert.equal(google.starts.length, 0);
});

onBoth('left at once, a text meal is sent right then, once', { ai: true, clock: NOON }, async (app) => {
  const { google, page } = app;
  google.answers = [mealAnswer('Zauberbrei', BREI)];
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
  await estimated(app);
  assert.equal(google.starts.length, 0);
  await visibility(page, 'hidden');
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
    google.answers = [mealAnswer('Zauberbrei', BREI)];
    await enterPhoto(app);
    await estimated(app);
    await visibility(page, 'hidden');
    await app.settle();
    assert.equal(google.starts.length, 0);
    await visibility(page, 'visible');
    await started(app);
    // Without waiting for the 5 s.
    assert.ok(await page.evaluate((at) => Date.now() - at, (await background(app)).lastChange) < 5000);
    assert.deepEqual(google.starts[0].body.input.map((part) => part.type), ['text', 'image']);
  });

onBoth('the seventh check of a day waits, but goes in the last 2 hours before the reset', {
  clock: '2027-01-06T06:58:00+01:00',
}, async (app) => {
  const { google, page } = app;
  const checks = [0, 1, 2, 3, 4, 5].map((i) => Date.parse(`2027-01-05T1${i}:00:00+01:00`));
  await seed(app, [storedMeal('m1', 'Brei', BREI)],
    { background: { check: null, ideas: null, checks, lastIdeas: null, lastChange: null, gone: [] } });
  await page.clock.fastForward('00:30');
  await visibility(page, 'visible');
  await app.settle();
  assert.equal(google.starts.length, 0);
  await page.clock.fastForward('02:00'); // the reset is at 9:00
  await visibility(page, 'visible');
  await started(app);
  assert.equal((await background(app)).checks.length, 7);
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
  await started(app, 2);
  await numbered(app);
  await page.clock.fastForward('00:06'); // the second
  await ended(app);
  await page.clock.fastForward('05:00');
  await app.reload();
  await visibility(page, 'visible');
  await page.clock.fastForward('05:00');
  assert.equal(google.starts.length, 2);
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
