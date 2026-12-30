// Two open tabs share the database: neither overwrites what the other stored, and only the one looked at asks.
import assert from 'node:assert/strict';
import { mealAnswer, onBoth, until, visibility } from './helpers.js';

const profile = async (app) => app.db('getValue', 'profile');

async function second(app) {
  const page = await app.context.newPage();
  page.on('pageerror', (error) => app.errors.push(`pageerror: ${error.message}`));
  await page.goto(app.server.url);
  await page.getByRole('heading', { level: 1 }).waitFor();
  return page;
}

const goal = async (page, label, value) => {
  await page.getByRole('navigation', { name: 'Bereiche' }).getByRole('button', { name: 'Einstellungen', exact: true }).click();
  await page.getByRole('textbox', { name: label }).fill(value);
};

onBoth('a change in one tab is not undone by the other', async (app) => {
  const other = await second(app);
  await goal(other, 'Eiweiß', '90');
  await until(async () => (await profile(app))?.goal.protein === 90, 'stored');
  await goal(app.page, 'Kalorien', '1900');
  await until(async () => (await profile(app)).goal.kcal === 1900, 'stored');
  assert.deepEqual([(await profile(app)).goal.kcal, (await profile(app)).goal.protein], [1900, 90]);

  // A meal entered in one shows in the other without a reload.
  await other.getByRole('navigation', { name: 'Bereiche' }).getByRole('button', { name: 'Heute', exact: true }).click();
  await other.getByRole('textbox', { name: 'Was hast du gegessen?' }).fill('Zauberbrei');
  await other.getByRole('button', { name: 'Eintragen', exact: true }).click();
  await app.tab('Heute');
  await app.meal('Zauberbrei').waitFor();
});

onBoth('a field in use is not reloaded until it is left; a hidden tab reloads at once', async (app) => {
  const { page } = app;
  const other = await second(app);
  await app.tab('Einstellungen');
  const kcal = page.getByRole('textbox', { name: 'Kalorien' });
  await kcal.focus();
  await goal(other, 'Eiweiß', '80');
  await app.settle();
  assert.equal(await page.getByRole('textbox', { name: 'Eiweiß' }).inputValue(), '');
  await kcal.blur();
  await page.waitForFunction(() => document.querySelector('input[aria-label="Eiweiß"]').value === '80');

  await kcal.focus();
  await visibility(page, 'hidden');
  await goal(other, 'Eiweiß', '70');
  await page.waitForFunction(() => document.querySelector('input[aria-label="Eiweiß"]').value === '70');
});

onBoth('a hidden tab asks nothing; looked at again it asks once', { ai: true }, async (app) => {
  const { google, page } = app;
  google.answers = [mealAnswer('Zauberbrei mit Obst', [['Zauberbrei', 200, 100, 5]])];
  await visibility(page, 'hidden');
  await app.enter('Zauberbrei');
  await app.settle();
  assert.equal(google.requests.length, 0);
  await visibility(page, 'visible');
  await app.meal('Zauberbrei mit Obst').waitFor();
  assert.equal(google.requests.length, 1);
});

onBoth('what waits is asked by one tab only, and the answer keeps what the other stored meanwhile', { ai: true }, async (app) => {
  const { google, page } = app;
  const gate = google.gate();
  google.answers = [{ after: gate.after, value: mealAnswer('Zauberbrei mit Obst', [['Zauberbrei', 200, 100, 5]]) }];
  await app.enter('Zauberbrei');
  await until(() => google.requests.length === 1, 'the request');
  const other = await second(app);
  await visibility(page, 'hidden');
  await goal(other, 'Eiweiß', '60');
  await until(async () => (await profile(app))?.goal.protein === 60, 'stored');
  await other.getByRole('navigation', { name: 'Bereiche' }).getByRole('button', { name: 'Heute', exact: true }).click();
  await other.getByRole('textbox', { name: 'Was hast du gegessen?' }).fill('Zauberkuchen');
  gate.open();
  await until(async () => (await app.db('getAll', 'meals'))[0].state === 'estimated', 'estimated');
  await app.settle();
  assert.equal(google.requests.length, 1);
  assert.equal((await profile(app)).goal.protein, 60);
  assert.equal((await app.db('getValue', 'counter')).flashLite, 1);
  await other.getByText('Zauberbrei mit Obst').waitFor();
});
