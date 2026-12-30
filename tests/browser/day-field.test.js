// Date fields as iOS uses them: today is put in and „change“ is sent as soon as the picker opens, and again with every
// turn of the wheel, long before the field is left.
import assert from 'node:assert/strict';
import { onBoth, storedMeal, until, visibility } from './helpers.js';

const NOON = '2027-01-10T12:00:00+01:00';

// One turn of the wheel: the field keeps the focus.
const turn = (field, value) => field.evaluate((input, next) => {
  input.focus();
  input.value = next;
  input.dispatchEvent(new Event('input', { bubbles: true }));
  input.dispatchEvent(new Event('change', { bubbles: true }));
}, value);
const leave = (field) => field.evaluate((input) => input.blur());

async function start(app, ...days) {
  for (const day of days) {
    await app.db('putRecord', 'meals', storedMeal(`m${day}`, `Brei ${day}`, [['Zauberbrei', 300, 100]], { at: `2027-01-${day}T12:00:00+01:00` }));
  }
  await app.reload();
  await app.tab('Verlauf');
}

const other = (app) => app.page.getByLabel('Anderen Tag nachtragen');

onBoth('choosing a day survives a picker that says „change“ at once', { clock: NOON }, async (app) => {
  const { page } = app;
  await start(app, '09', '08');
  // Never empty: the newest day with nothing on it.
  assert.equal(await other(app).inputValue(), '2027-01-07');
  await turn(other(app), '2027-01-10');
  await turn(other(app), '2027-01-03');
  await app.settle();
  await app.heading('Verlauf').waitFor();
  assert.equal(await other(app).inputValue(), '2027-01-03');

  // Something is stored and drawn while the picker is open: same field, still focused, same value.
  await other(app).evaluate((input) => { window.__field = input; });
  // (A visible page waits while a field is in use; said to be hidden, it takes over and draws at once.)
  await visibility(page, 'hidden');
  const changed = storedMeal('m09', 'Neuer Brei', [['Zauberbrei', 300, 100]], { at: '2027-01-07T12:00:00+01:00' });
  const second = await app.context.newPage();
  await second.goto(app.server.url);
  await second.getByRole('heading', { level: 1 }).waitFor();
  await second.evaluate(async (meal) => {
    const db = await import(new URL('db.js', location.href).href);
    await db.putRecord('meals', meal);
    new BroadcastChannel('food-changes').postMessage({ hidden: false });
  }, changed);
  await second.close();
  await visibility(page, 'visible');
  await page.getByRole('main').getByRole('button', { name: /7\.1\./ }).waitFor();
  assert.ok(await other(app).evaluate((input) => input === window.__field && document.activeElement === input));
  assert.equal(await other(app).inputValue(), '2027-01-03');

  // No day after today, and none at all, can be opened.
  await turn(other(app), '2027-01-11');
  assert.ok(await app.button('Tag öffnen').isDisabled());
  await turn(other(app), '');
  assert.ok(await app.button('Tag öffnen').isDisabled());
  await leave(other(app));
  await until(async () => !!(await other(app).inputValue()), 'a value again');

  await turn(other(app), '2027-01-03');
  await app.button('Tag öffnen').click();
  await app.settle();
  await app.heading(/3\.1\./).waitFor();
  // Coming back the suggestion is worked out again.
  await app.button('Verlauf').first().click();
  await app.settle();
  assert.equal(await other(app).inputValue(), '2027-01-09'); // the meal of that day has moved to the 7th
});

onBoth('moving a meal to another day while the wheel turns', { clock: NOON }, async (app) => {
  const { page } = app;
  await start(app, '09');
  await page.getByRole('main').getByRole('button', { name: /^Gestern/ }).click();
  await app.settle();
  await page.getByRole('button', { name: /Brei 09/ }).click();
  await app.settle();
  const field = page.getByLabel('Tag', { exact: true });
  const day = async () => (await app.db('getRecord', 'meals', 'm09')).at.slice(0, 10);
  for (const value of ['2027-01-10', '2027-01-06', '2027-01-04']) await turn(field, value);
  await until(async () => await day() === '2027-01-04', 'the last one');
  assert.equal(await field.inputValue(), '2027-01-04');
  assert.ok(await field.evaluate((input) => document.activeElement === input));
  assert.equal(await page.getByRole('textbox', { name: 'Name' }).inputValue(), 'Brei 09');
  // A day to come and an empty field are passed over; leaving shows what is stored.
  await turn(field, '2027-01-12');
  await turn(field, '');
  await turn(field, '2027-01-12');
  assert.equal(await day(), '2027-01-04');
  await leave(field);
  await until(async () => await field.inputValue() === '2027-01-04', 'the stored day');
});
