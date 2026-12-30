// What a meal says about its second look, and the name the check may put right.
import assert from 'node:assert/strict';
import { checkAnswer, cutOff, EVENING, mealAnswer, onBoth, seed, storedMeal, until } from './helpers.js';

// Name, grams, kcal and protein per 100 g.
const SHAKE = ['Zaubershake', 300, 100, 10];
const CAKE = ['Zauberkuchen', 250, 40, 0];
const mealOf = async (app, id) => (await app.db('getAll', 'meals')).find((meal) => meal.id === id);
const totals = (app) => app.page.getByRole('region', { name: 'Summe' });
const open = async (app, name) => {
  await app.meal(name).click();
  await app.settle();
};
const back = async (app) => {
  await app.tabButton('Heute').click();
  await app.heading('Heute').waitFor();
  await app.settle();
};
const answered = async (app) => {
  await until(() => app.google.starts.length, 'the start');
  await until(async () => (await app.db('getValue', 'background')).check?.requests.at(-1)?.id, 'the number');
};

onBoth('the list and the meal say what became of the second look', { clock: EVENING }, async (app) => {
  const { page } = app;
  // Name, what is stored, the word in the list, the line in the meal.
  const cases = [
    ['Geprüft', { state: 'checked' }, 'nachgeprüft', 'Nachgeprüft.'],
    ['Geändert', { state: 'checked', byHand: true }, 'von dir angepasst', 'Nachgeprüft, danach von dir angepasst.'],
    ['Selbst', { byHand: true }, 'von dir angepasst', 'Von dir angepasst, wird nicht nachgeprüft.'],
    ['Benannt', { byHand: true, nameOnly: true, named: true }, 'schnell geschätzt', 'Schnelle Schätzung.'],
    ['Tabelle', { exact: true }, 'nach Tabelle', 'Aus der Nährwerttabelle, mit deinen Mengen.'],
    ['Vorgekocht', { source: 'prepared', state: 'checked' }, 'vorgekocht', 'Vorgekocht.'],
    ['Getippt', { source: 'hand', byHand: true }, 'von Hand', 'Von Hand eingetragen.'],
    ['Offen', {}, 'schnell geschätzt', 'Schnelle Schätzung.'],
  ];
  for (const [i, [name, extra]] of cases.entries()) await app.db('putRecord', 'meals', storedMeal(`m${i}`, name, [SHAKE], extra));
  await app.reload();
  await page.setViewportSize({ width: 320, height: 640 });
  await page.evaluate(() => { document.documentElement.style.fontSize = '150%'; });
  assert.deepEqual(await cutOff(page), []);
  for (const [name, , word, line] of cases) {
    assert.match((await app.meal(name).innerText()).replace(/\s+/g, ' '), new RegExp(`12:00 · ${word}`), name);
    await open(app, name);
    const text = await totals(app).innerText();
    assert.ok(text.includes(line), `${name}: ${text}`);
    assert.deepEqual(await cutOff(page), [], name);
    await back(app);
  }
  // The same words in „Verlauf“.
  await app.tab('Verlauf');
  await page.getByRole('main').getByRole('button', { name: /^Heute/ }).click();
  await app.settle();
  assert.match(await app.meal('Selbst').innerText(), /von dir angepasst/);
});

onBoth('a name typed by hand changes no word, a portion does', { clock: EVENING }, async (app) => {
  await app.db('putRecord', 'meals', storedMeal('m1', 'Brei', [SHAKE], { state: 'checked' }));
  await app.reload();
  await open(app, 'Brei');
  await app.page.getByRole('textbox', { name: 'Name' }).fill('Mein Brei');
  await totals(app).getByText('Nachgeprüft.', { exact: true }).waitFor();
  await app.page.getByRole('radio', { name: '2', exact: true }).check();
  await totals(app).getByText('Nachgeprüft, danach von dir angepasst.').waitFor();
  const meal = await mealOf(app, 'm1');
  assert.deepEqual([meal.byHand, meal.nameOnly, meal.named], [true, undefined, true]);
});

onBoth('a waiting check is named, then the one under way, then done; a small change renames silently', {
  clock: EVENING,
}, async (app) => {
  const { google } = app;
  google.background = [{ value: checkAnswer([1, [SHAKE], 'nur ein Shake', 'Zaubershake, Kirsch']) }];
  await seed(app, [storedMeal('m1', 'Shake und Kuchen', [SHAKE, ['Zauberkuchen', 250, 0, 0]])]);
  await answered(app);
  await open(app, 'Shake und Kuchen');
  await totals(app).getByText('Wird gerade nachgeprüft.').waitFor();
  await app.page.clock.fastForward('00:06');
  await totals(app).getByText('Nachgeprüft.', { exact: true }).waitFor();
  const meal = await mealOf(app, 'm1');
  assert.deepEqual([meal.name, meal.items.length, meal.review], ['Zaubershake, Kirsch', 1, undefined]);
  await back(app);
  assert.match(await app.meal('Zaubershake, Kirsch').innerText(), /nachgeprüft/);
});

onBoth('a visible change renames, is not said twice, and „Rückgängig“ brings the old name back; a given name stays', {
  clock: EVENING,
}, async (app) => {
  const { google, page } = app;
  google.background = [{ value: checkAnswer(
    [1, [SHAKE], 'Kuchen war der Geschmack', 'Zaubershake'],
    [2, [SHAKE], 'Kuchen war der Geschmack', 'Zaubershake'],
  ) }];
  await seed(app, [
    storedMeal('m1', 'Shake und Kuchen', [SHAKE, CAKE]),
    storedMeal('m2', 'Mein Frühstück', [SHAKE, CAKE], { named: true, at: '2027-01-05T08:00:00+01:00' }),
  ]);
  await answered(app);
  await app.page.clock.fastForward('00:06');
  await until(async () => (await mealOf(app, 'm1')).review, 'the check');
  assert.deepEqual([(await mealOf(app, 'm1')).name, (await mealOf(app, 'm2')).name], ['Zaubershake', 'Mein Frühstück']);
  await open(app, 'Zaubershake');
  await page.getByRole('region', { name: 'Nachgeprüft' }).waitFor();
  assert.doesNotMatch(await totals(app).innerText(), /prüft/);
  await app.button('Rückgängig').click();
  await until(async () => (await mealOf(app, 'm1')).name === 'Shake und Kuchen', 'the old name');
  await totals(app).getByText('Nachgeprüft, danach von dir angepasst.').waitFor();
});

onBoth('a meal just entered is announced for the check, which then shows under way', { clock: EVENING, ai: true }, async (app) => {
  app.google.answers = [mealAnswer('Zauberbrei', [SHAKE])];
  await app.enter('zauberbrei');
  await app.meal('Zauberbrei').getByText('300 kcal').waitFor();
  await open(app, 'Zauberbrei');
  await totals(app).getByText('Schnelle Schätzung, wird noch nachgeprüft.').waitFor();
  await app.page.clock.fastForward('00:06');
  await totals(app).getByText('Wird gerade nachgeprüft.').waitFor();
});
