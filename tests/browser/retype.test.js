// The text of a meal can be corrected there; it is then estimated again.
import assert from 'node:assert/strict';
import { cutOff, mealAnswer, onBoth, storedMeal, until } from './helpers.js';

const NOON = '2027-01-05T12:30:00+01:00';
// Name, grams, kcal and protein per 100 g.
const OLD = ['Zauberbrei', 300, 100, 10];
const NEW = mealAnswer('Zaubersuppe', [['Zaubersuppe', 400, 50, 5]]);
const mealOf = async (app, id) => (await app.db('getAll', 'meals')).find((meal) => meal.id === id);
const row = (app) => app.page.locator('.input-row');
const field = (app) => app.page.getByRole('textbox', { name: 'Text der Mahlzeit' });
const submit = (app) => app.page.getByRole('dialog').getByRole('button', { name: 'Neu schätzen' });
const asked = (app) => app.google.requests.filter((request) => request.body);
const open = async (app, id, extra, answer = NEW) => {
  app.google.answers = [answer];
  await app.db('putRecord', 'meals', storedMeal(id, 'Zauberbrei', [OLD], extra));
  await app.reload();
  await app.meal(extra?.name ?? 'Zauberbrei').click();
  await app.settle();
};
const retype = async (app, text) => {
  await row(app).click();
  await field(app).fill(text);
  await submit(app).click();
};

onBoth('a corrected text is estimated again with one request; the name follows', { clock: NOON, ai: true }, async (app) => {
  const { page } = app;
  const gate = app.google.gate();
  await open(app, 'm1', { source: 'voice', input: 'zauberbrei' }, { after: gate.after, value: NEW });
  assert.match(await row(app).innerText(), /Verstanden: zauberbrei\s+Ändern/);
  await row(app).click();
  assert.equal(await submit(app).isDisabled(), true, 'unchanged');
  await field(app).fill('  ');
  assert.equal(await submit(app).isDisabled(), true, 'empty');
  await field(app).fill('zaubersuppe');
  await page.setViewportSize({ width: 320, height: 640 });
  assert.deepEqual(await cutOff(page), []);
  await submit(app).click();
  await page.getByText('Wird geschätzt …').waitFor();
  // The old values and the old text stay stored until there are new ones.
  const waiting = await mealOf(app, 'm1');
  assert.deepEqual([waiting.input, waiting.items[0].name], ['zauberbrei', 'Zauberbrei']);
  assert.match(await row(app).innerText(), /zaubersuppe/);
  gate.open();
  await until(async () => (await mealOf(app, 'm1')).items[0].name === 'Zaubersuppe', 'the new values');
  const meal = await mealOf(app, 'm1');
  assert.deepEqual([meal.name, meal.input, meal.source, meal.typed, meal.byHand], ['Zaubersuppe', 'zaubersuppe', 'voice', true, false]);
  await row(app).getByText('Eingegeben: zaubersuppe').waitFor();
  assert.equal(asked(app).length, 1);
  assert.match(JSON.stringify(asked(app)[0].body), /zaubersuppe/);
});

onBoth('values adjusted by hand are asked about once, a given name stays, and the old values can be kept', {
  clock: NOON, ai: true,
}, async (app) => {
  const { page } = app;
  // Google fails first: the old values can be kept.
  await open(app, 'm1', { name: 'Mein Essen', named: true, byHand: true }, 500);
  await row(app).click();
  await page.getByRole('dialog').getByText('auch deine Änderungen').waitFor();
  await field(app).fill('zaubersuppe');
  await submit(app).click();
  await page.getByRole('button', { name: 'Alte Werte behalten' }).click();
  assert.equal(await page.getByRole('dialog').count(), 0);
  assert.match(await row(app).innerText(), /zauberbrei/);
  app.google.answers = [NEW];
  await retype(app, 'zaubersuppe');
  await until(async () => (await mealOf(app, 'm1')).items[0].name === 'Zaubersuppe', 'the new values');
  const meal = await mealOf(app, 'm1');
  assert.deepEqual([meal.name, meal.input, meal.byHand, meal.nameOnly], ['Mein Essen', 'zaubersuppe', true, true]);
});

onBoth('a text corrected before is taken from memory without a request, with „Rückgängig“', { clock: NOON, ai: true }, async (app) => {
  await app.db('putRecord', 'meals', storedMeal('old', 'Zaubersuppe', [['Zaubersuppe', 400, 50, 5]], {
    state: 'checked', at: '2027-01-04T12:00:00+01:00',
  }));
  await open(app, 'm1', { name: 'Zauberbrei' });
  await retype(app, 'zaubersuppe');
  await until(async () => (await mealOf(app, 'm1')).items[0].name === 'Zaubersuppe', 'taken over');
  assert.deepEqual([(await mealOf(app, 'm1')).state, asked(app).length], ['checked', 0]);
  await app.button('Rückgängig').click();
  await until(async () => (await mealOf(app, 'm1')).input === 'zauberbrei', 'back');
});

onBoth('a picture takes a text in addition; without the AI there is nothing to tap', { clock: NOON, ai: true }, async (app) => {
  await app.db('putRecord', 'photos', { id: 'p1', at: Date.parse(NOON), images: ['aW1hZ2U='] });
  await open(app, 'm1', { source: 'photo', input: '', photo: 'p1' });
  assert.match(await row(app).innerText(), /Kein Text zum Foto\s+Ergänzen/);
  await retype(app, 'mit zaubersuppe');
  await until(async () => (await mealOf(app, 'm1')).input === 'mit zaubersuppe', 'asked');
  // With a picture the text may be emptied again.
  await row(app).click();
  await field(app).fill('');
  assert.equal(await submit(app).isDisabled(), false);
  await app.page.getByRole('button', { name: 'Abbrechen' }).click();
  await app.db('putValue', 'ai', { on: false, key: '' });
  await app.reload();
  await app.meal('Zaubersuppe').click();
  await app.settle();
  assert.equal(await row(app).count(), 0);
  await app.page.getByText('Eingegeben: mit zaubersuppe').waitFor();
});
