// „Für mich“ and „Für andere“: how large one's own portion is, and normal portions cooked along with it.
import assert from 'node:assert/strict';
import { portionsText } from '../../prepared.js';
import { cutOff, onBoth } from './helpers.js';

const NOON = '2027-01-05T12:00:00+01:00';
const EVENING = '2027-01-05T19:00:00+01:00';
const BIG = { goal: { kcal: 3000, protein: 100, direction: 'keep' } };

async function openIdeas(app, profile) {
  await app.db('putValue', 'intro', 'done');
  if (profile) await app.db('putValue', 'profile', profile);
  await app.reload();
  await app.tab('Essen');
}

async function openFirst(app) {
  await app.page.locator('.suggestion .suggestion-open').first().click();
  await app.settle();
}

async function cook(app) {
  await app.button('Koche ich').click();
  await app.settle();
}

async function back(app) {
  await app.page.goBack();
  await app.settle();
}

const amounts = async (app) => (await app.page.locator('.recipe strong').allTextContents())
  .map((text) => Number(text.replace(' g', '').replace(',', '.')));
const title = (app) => app.page.locator('[data-key$="items"] h2').textContent();
const note = (app) => app.page.locator('.fit-note').textContent();
const facts = (app) => app.page.locator('[data-key$="facts"]').textContent();
const counter = (app, name) => app.page.getByRole('group', { name, exact: true }).locator('strong').textContent();
const counted = async (app) => [await counter(app, 'Für mich'), await counter(app, 'Für andere')];
const press = (app, name, direction = 'mehr') => app.button(`${name}: eine Portion ${direction}`).click();
const FRACTIONS = '⅛¼⅜½⅝¾⅞';
// „1¼“ as a number.
const num = (text) => Number(text.replace(new RegExp(`[${FRACTIONS}]`), '') || 0) + (FRACTIONS.indexOf(text.at(-1)) + 1) / 8;
const fitSwitch = (app) => app.page.getByRole('switch', { name: 'An mein Ziel anpassen' });

// The pot is `mine` fitted and `others` normal portions, rounded only as a sum (to 5 g, below 20 g to 1 g).
const addsUp = (fitted, normal, mine, others, pot) => pot.length === fitted.length
  && pot.every((value, i) => Math.abs(value - (mine * fitted[i] + others * normal[i])) <= 2.5);

onBoth('others get normal portions, not the fitted one again', { clock: NOON }, async (app) => {
  const { page } = app;
  await openIdeas(app, BIG);
  await openFirst(app);
  assert.deepEqual(await counted(app), ['1', '0']);
  assert.equal(await title(app), 'Deine Portion für mittags');
  const line = await note(app);
  const [, factor, after, before] = line.match(/^Vorschlag: ([\d⅛¼⅜½⅝¾⅞]+) Portion(?:en)? \((\d+) statt (\d+) kcal\)$/);
  // Rounded to an eighth.
  assert.ok(Math.abs(num(factor) - after / before) <= 1 / 16 + 0.001, line);
  assert.ok(!(await facts(app)).includes('für dich'));
  assert.ok(await app.button('Für mich: eine Portion weniger').isDisabled());
  assert.ok(await app.button('Für andere: eine Portion weniger').isDisabled());
  const fitted = await amounts(app);
  await cook(app);
  await fitSwitch(app).uncheck();
  const normal = await amounts(app);
  assert.notDeepEqual(normal, fitted);
  await fitSwitch(app).check();
  await back(app);

  await press(app, 'Für andere');
  assert.equal(await title(app), `Zutaten für ${portionsText(num(factor) + 1)}`);
  assert.equal(await note(app), `${factor} für dich (${after} kcal) + 1 normale (${before} kcal)`);
  assert.match(await facts(app), / je Portion für dich$/);
  const two = await amounts(app);
  assert.ok(addsUp(fitted, normal, 1, 1, two), `${fitted} + ${normal} != ${two}`);
  assert.ok(!addsUp(fitted, fitted, 1, 1, two), 'not twice the fitted one');

  await cook(app);
  assert.deepEqual(await counted(app), ['1', '1']);
  assert.deepEqual(await amounts(app), two);
  // My one portion stays the one for today's meal: no choice of another.
  assert.equal(await page.getByRole('radio').count(), 0);
  assert.match(await app.button('Gegessen').getAttribute('class'), /\bprimary\b/);
  assert.ok((await app.button('Aufheben für später').boundingBox()).y > (await app.button('Gegessen').boundingBox()).y);

  // Without the fitting mine is a normal one too.
  await fitSwitch(app).uncheck();
  assert.equal(await title(app), 'Zutaten für 2 Portionen');
  assert.equal(await note(app), '1 für dich + 1 für andere');
  assert.ok(addsUp(normal, normal, 1, 1, await amounts(app)));
  await fitSwitch(app).check();

  // Others back at none: exactly the fitted amounts.
  await press(app, 'Für andere', 'weniger');
  assert.deepEqual(await amounts(app), fitted);
  assert.equal(await title(app), 'Deine Portion für mittags');
  await press(app, 'Für andere');
  await back(app);
  assert.deepEqual(await counted(app), ['1', '1']);
});

onBoth('cooking ahead takes normal portions, for three and three', { clock: NOON }, async (app) => {
  const { page } = app;
  await openIdeas(app, BIG);
  await page.getByRole('switch', { name: 'Zum Vorkochen' }).check();
  await openFirst(app);
  assert.deepEqual(await counted(app), ['3', '0']);
  assert.match(await facts(app), / je Portion$/);
  assert.equal(await page.locator('.fit-note').count(), 0);
  await press(app, 'Für mich', 'weniger');
  await press(app, 'Für mich', 'weniger');
  assert.equal(await title(app), 'Zutaten für 1 Portion');
  assert.equal(await page.locator('.fit-note').count(), 0);
  const normal = await amounts(app);
  await cook(app);
  assert.equal(await fitSwitch(app).count(), 0);
  assert.equal(await page.getByRole('radio').count(), 0);
  await press(app, 'Für mich');
  await press(app, 'Für mich');
  for (let i = 0; i < 3; i += 1) await press(app, 'Für andere');
  assert.equal(await title(app), 'Zutaten für 6 Portionen');
  assert.equal(await note(app), '3 für dich + 3 für andere');
  assert.ok(addsUp(normal, normal, 3, 3, await amounts(app)));
  assert.match(await app.button('Aufheben für später').getAttribute('class'), /\bprimary\b/);
  assert.ok((await app.button('Gegessen').boundingBox()).y > (await app.button('Aufheben für später').boundingBox()).y);

  // Only mine are kept, marked as part of a shared pot.
  await app.button('Aufheben für später').click();
  await page.getByText('3 Portionen aufgehoben').waitFor();
  await app.settle();
  const [entry] = await app.db('getAll', 'prepared');
  assert.deepEqual([entry.portions, entry.left, entry.shared], [3, 3, true]);
  assert.deepEqual(entry.items.map((item) => item.grams), normal);
  assert.deepEqual(await counted(app), ['3', '0']); // forgotten
  await app.button('Rückgängig').click();
  await app.settle();
  assert.deepEqual(await app.db('getAll', 'prepared'), []);
});

onBoth('„Gegessen“ enters one portion of mine, and undo takes it back', { clock: EVENING }, async (app) => {
  const { page } = app;
  await openIdeas(app, BIG);
  await openFirst(app);
  assert.equal(await title(app), 'Deine Portion für abends');
  const fitted = await amounts(app);
  await press(app, 'Für andere');
  await cook(app);
  await app.button('Gegessen').click();
  await page.getByText('1 Portion eingetragen').waitFor();
  await app.settle();
  const [meal] = await app.db('getAll', 'meals');
  assert.equal(meal.portion, 1);
  assert.deepEqual(meal.items.map((item) => item.grams), fitted);
  assert.deepEqual(await app.db('getAll', 'prepared'), []);
  assert.deepEqual(await counted(app), ['1', '0']); // forgotten
  await app.button('Rückgängig').click();
  await app.settle();
  assert.deepEqual(await app.db('getAll', 'meals'), []);
});

onBoth('weighing a shared pot says to weigh only one’s own part', { clock: NOON }, async (app) => {
  const { page } = app;
  await openIdeas(app);
  await openFirst(app);
  assert.equal(await note(app), 'Vorschlag: 1 Portion');
  await press(app, 'Für andere');
  assert.equal(await note(app), '1 für dich + 1 für andere');
  await cook(app);
  await app.button('Aufheben für später').click();
  await app.settle();
  await app.tab('Heute');
  await page.getByRole('button', { name: /noch 1 Portion/ }).click();
  await app.settle();
  await page.getByText('Wiege nur deinen Teil.').waitFor();
  await app.button('Topf wiegen').click();
  await page.getByText('Wiege nur deinen Teil.').waitFor();
});

onBoth('both counters fit on a narrow screen with large text', { clock: NOON }, async (app) => {
  const { page } = app;
  await page.setViewportSize({ width: 320, height: 640 });
  await openIdeas(app, BIG);
  await openFirst(app);
  await page.evaluate(() => { document.documentElement.style.fontSize = '150%'; });
  for (let i = 0; i < 3; i += 1) await press(app, 'Für andere');
  assert.deepEqual(await cutOff(page), []);
  await cook(app);
  await press(app, 'Für mich');
  assert.deepEqual(await cutOff(page), []);
});
