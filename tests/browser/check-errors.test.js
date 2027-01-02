// What the later check does when Google does not answer as hoped, and that dropped work brings nothing back.
import assert from 'node:assert/strict';
import { checkAnswer, EVENING, mealAnswer, onBoth, seed, storedMeal, until, visibility } from './helpers.js';

const BREI = [['Zauberbrei', 200, 100, 5]];
const MORE = checkAnswer([1, [['Zauberbrei', 400, 100, 5]], 'mehr']);
const seedOne = (app) => seed(app, [storedMeal('m1', 'Brei', BREI)]);
const meal = async (app) => (await app.db('getAll', 'meals'))[0];
const jobOf = async (app) => (await app.db('getValue', 'background'))?.check ?? null;
const counter = (app) => app.db('getValue', 'counter');
const started = (app, n) => until(() => app.google.starts.length >= n, `start ${n}`);
const models = (app) => app.google.starts.map((made) => made.model);
const ended = (app) => until(async () => !(await jobOf(app)), 'the end of the job');
const numbered = (app, i = 0) => until(async () => (await jobOf(app))?.requests[i]?.id, 'the number');

onBoth('an overloaded Helium is asked three times, nobody stands in, and the next check waits', { clock: EVENING },
  async (app) => {
    const { google, page } = app;
    google.background = [{ status: 503 }];
    await seedOne(app);
    await started(app, 1);
    await until(async () => (await jobOf(app))?.requests[0]?.result, 'the first failure');
    await page.clock.fastForward('01:01');
    await started(app, 2);
    await until(async () => (await jobOf(app))?.requests[1]?.result, 'the second failure');
    await page.clock.fastForward('03:01');
    await started(app, 3);
    await ended(app);
    assert.deepEqual(models(app), Array(3).fill('gemini-helium'));
    const { helium, hydrogen } = await counter(app);
    assert.deepEqual([helium, hydrogen], [3, 0]);
    assert.equal((await meal(app)).state, 'estimated');
    // Also after an hour, when the meal may be sent again, the check waits; then it asks once only.
    await page.clock.fastForward('01:05:00');
    await app.reload();
    await app.settle();
    assert.equal(google.starts.length, 3);
    await page.clock.fastForward('01:00:00');
    await visibility(page, 'visible');
    await started(app, 4);
    await ended(app);
    await page.clock.fastForward('10:00');
    assert.equal(google.starts.length, 4);
    assert.equal(await app.page.locator('#error').isVisible(), false);
  });

onBoth('after a 429 of Helium nothing more is checked that day', { clock: EVENING }, async (app) => {
  const { google, page } = app;
  google.background = [{ status: 429 }];
  await seedOne(app);
  await started(app, 1);
  await ended(app);
  await app.reload();
  await visibility(page, 'visible');
  await page.clock.fastForward('05:00');
  assert.equal(google.starts.length, 1);
  assert.deepEqual((await counter(app)).empty, ['helium']);
});

onBoth('a 429 that comes when the answer is fetched ends the model for the day', { clock: EVENING }, async (app) => {
  const { google, page } = app;
  google.background = [{ failed: 'resource_exhausted' }];
  await seedOne(app);
  await started(app, 1);
  await numbered(app);
  await page.clock.fastForward('00:06');
  await ended(app);
  assert.deepEqual((await counter(app)).empty, ['helium']);
  assert.equal(google.starts.length, 1);
});

onBoth('a slow check is waited for, nothing else is asked, and the answer is dropped at Google', {
  clock: EVENING,
}, async (app) => {
  const { google, page } = app;
  await seedOne(app);
  await started(app, 1);
  await numbered(app);
  await page.clock.fastForward('03:01');
  await app.settle();
  assert.equal(google.starts.length, 1);
  google.starts[0].entry.value = MORE;
  await page.clock.fastForward('00:20');
  await ended(app);
  assert.equal((await meal(app)).items[0].grams, 400);
  await until(() => google.drops.length === 1, 'the drop');
  assert.deepEqual(google.drops.map((d) => `${d.id} ${d.how}`), ['i1 delete']);
});

onBoth('without a network nothing is sent, and a look that fails is no failure', { ai: true, clock: EVENING }, async (app) => {
  const { google, page } = app;
  // The estimate arrives when the network is gone already: its check would go at once.
  const answer = google.gate();
  google.answers = [{ value: mealAnswer('Zauberbrei', BREI), after: answer.after }];
  await app.enter('Zauberbrei');
  await until(() => google.requests.length === 1, 'asked');
  await app.context.setOffline(true);
  answer.open();
  await app.meal('Zauberbrei').getByText('200 kcal').waitFor();
  await page.clock.fastForward('05:00');
  assert.equal(google.starts.length, 0);
  await app.context.setOffline(false);
  await started(app, 1);
  await numbered(app);
  await app.context.setOffline(true);
  await page.clock.fastForward('00:30');
  assert.equal((await jobOf(app)).requests[0].result, null);
  google.starts[0].entry.value = MORE;
  await app.context.setOffline(false);
  await ended(app);
  assert.equal((await meal(app)).items[0].grams, 400);
  assert.equal(google.starts.length, 1);
});

onBoth('switching the AI off drops the check, also a start that is still under way', { clock: EVENING },
  async (app) => {
    const { google, page } = app;
    const gate = google.gate();
    google.background = [{ startAfter: gate.after, value: MORE }];
    await seedOne(app);
    await started(app, 1);
    await app.tab('Mehr');
    await page.getByRole('switch', { name: 'Schätzen mit KI' }).click();
    await ended(app);
    gate.open();
    await until(() => google.drops.some((d) => d.how === 'cancel') && google.drops.some((d) => d.how === 'delete'),
      'the drop');
    await page.clock.fastForward('05:00');
    assert.equal((await meal(app)).items[0].grams, 200);
    assert.equal(google.looks.length, 0);
  });

onBoth('a changed key drops with the old one', { clock: EVENING }, async (app) => {
  const { google, page } = app;
  await seedOne(app);
  await started(app, 1);
  await numbered(app);
  await app.tab('Mehr');
  await app.unfoldKey();
  await page.locator('input[type="password"]').fill('another-invented-key');
  await until(() => google.drops.length === 2, 'the drop');
  assert.deepEqual(google.drops.map((d) => d.key), ['invented-test-key', 'invented-test-key']);
});

onBoth('a refused key is said in the settings and nothing is asked again', { clock: EVENING }, async (app) => {
  const { google, page } = app;
  google.background = [{ status: 403 }];
  await seedOne(app);
  await started(app, 1);
  await ended(app);
  await visibility(page, 'visible');
  await page.clock.fastForward('10:00');
  assert.equal(google.starts.length, 1);
  assert.equal(await page.getByText('Google lehnt den Schlüssel ab.').count(), 0);
  await app.tab('Mehr');
  await page.getByText('Google lehnt den Schlüssel ab.').waitFor();
});
