// The number of a counter can be tapped: eighths unfold below it. From two portions of one's own on it is cooking ahead.
import assert from 'node:assert/strict';
import { cutOff, onBoth } from './helpers.js';

const NOON = '2027-01-05T12:00:00+01:00';
const item = (name, grams, kcal100) => ({ name, grams, kcal100, protein100: 8, carbs100: 10, fat100: 2, from: 'table' });
const DISH = {
  id: 'd1', name: 'Testtopf', minutes: 30, reheats: true, origin: 'own', steps: [],
  items: [item('Rinderhackfleisch, roh', 120, 200), item('Reis, roh', 80, 350)],
};
// A normal portion has 520 kcal; lunch gets 35 % of 1800, so rice is added up to 1¼ of that.
const GOAL = { goal: { kcal: 1800, protein: 100, direction: 'keep' } };

async function open(app, profile = GOAL) {
  await app.db('putValue', 'profile', profile);
  await app.db('putRecord', 'dishes', DISH);
  await app.reload();
  await app.tab('Mehr');
  await app.button('Meine Gerichte').click();
  await app.settle();
  await app.page.getByRole('button', { name: /^Testtopf/ }).click();
  await app.settle();
  await app.button('Koche ich').click();
  await app.settle();
}

const group = (app, name) => app.page.getByRole('group', { name, exact: true });
const value = (app, name) => group(app, name).locator('.value');
const shown = (app, name) => value(app, name).textContent();
const press = (app, name, direction = 'mehr') => app.button(`${name}: eine Portion ${direction}`).click();
const choice = (app, name, text) => group(app, name).getByRole('radio', { name: text, exact: true });
const pick = (app, name, text) => choice(app, name, text).check();
const rows = (app) => app.page.getByRole('radiogroup', { name: /: Achtel$/ });
const amounts = async (app) => (await app.page.locator('.recipe strong').allTextContents())
  .map((text) => Number(text.replace(' g', '').replace(',', '.')));
const title = (app) => app.page.locator('[data-key$="items"] h2').textContent();
const note = (app) => app.page.locator('.fit-note').textContent();
const fit = (app) => app.page.getByRole('switch', { name: 'An mein Ziel anpassen' });
const down = async (app) => {
  await press(app, 'Für mich', 'weniger');
  await press(app, 'Für mich', 'weniger');
};

onBoth('a tap on the number unfolds the eighths, one counter at a time, until the screen is left', { clock: NOON }, async (app) => {
  const { page } = app;
  await open(app);
  await down(app);
  const mine = value(app, 'Für mich');
  assert.equal(await mine.getAttribute('aria-expanded'), 'false');
  const box = await mine.boundingBox();
  assert.ok(box.width >= 44 && box.height >= 44, JSON.stringify(box));
  assert.equal(await rows(app).count(), 0);
  await mine.click();
  assert.equal(await mine.getAttribute('aria-expanded'), 'true');
  assert.equal(await rows(app).getByRole('radio').count(), 8);
  assert.ok(await choice(app, 'Für mich', '0').isChecked());
  await value(app, 'Für andere').click();
  assert.equal(await rows(app).count(), 1);
  assert.equal(await mine.getAttribute('aria-expanded'), 'false');
  await value(app, 'Für andere').click();
  assert.equal(await rows(app).count(), 0);
  await mine.click();
  await page.goBack();
  await app.settle();
  await app.button('Koche ich').click();
  await app.settle();
  assert.equal(await rows(app).count(), 0);
});

onBoth('whole portions and eighths, within their limits', { clock: NOON }, async (app) => {
  await open(app);
  await down(app);
  await value(app, 'Für mich').click();
  await pick(app, 'Für mich', '½');
  assert.equal(await shown(app, 'Für mich'), '1½');
  assert.equal(await value(app, 'Für mich').getAttribute('aria-label'), 'Für mich: 1 und ein Halb Portionen');
  await press(app, 'Für mich');
  assert.equal(await shown(app, 'Für mich'), '2½');
  await press(app, 'Für mich', 'weniger');
  await press(app, 'Für mich', 'weniger');
  assert.equal(await shown(app, 'Für mich'), '½');
  assert.ok(await app.button('Für mich: eine Portion weniger').isDisabled());
  assert.ok(await choice(app, 'Für mich', '0').isDisabled()); // none of one's own
  await pick(app, 'Für mich', '⅛');
  assert.equal(await shown(app, 'Für mich'), '⅛');
  await value(app, 'Für andere').click();
  await pick(app, 'Für andere', '½');
  await press(app, 'Für andere', 'weniger');
  assert.equal(await shown(app, 'Für andere'), '0');
  assert.ok(await app.button('Für andere: eine Portion weniger').isDisabled());
  for (let i = 0; i < 12; i += 1) await press(app, 'Für andere');
  assert.ok(await app.button('Für andere: eine Portion mehr').isDisabled());
  assert.ok(await choice(app, 'Für andere', '⅛').isDisabled());
  assert.ok(await choice(app, 'Für andere', '0').isChecked());
});

onBoth('below two the own portions are fitted and eaten all at once; from two on they are normal ones', { clock: NOON }, async (app) => {
  const { page } = app;
  await open(app);
  await down(app);
  assert.equal(await title(app), 'Deine Portion für mittags');
  const one = await amounts(app);
  assert.equal(await note(app), 'Vorschlag: 1¼ Portionen (643 statt 520 kcal)');
  await value(app, 'Für mich').click();
  await pick(app, 'Für mich', '½');
  // Still fitted, still today's.
  assert.equal(await title(app), 'Deine Portion für mittags');
  assert.equal(await note(app), '1½ × 1¼ für dich (964 kcal)');
  assert.ok((await amounts(app)).every((grams, i) => Math.abs(grams - 1.5 * one[i]) <= 2.5));
  assert.equal(await fit(app).count(), 1);
  await press(app, 'Für andere');
  assert.equal(await title(app), 'Zutaten für 2⅞ Portionen'); // 1½ × 1¼ + 1
  assert.equal(await note(app), '1½ × 1¼ für dich (964 kcal) + 1 normale (520 kcal)');
  await press(app, 'Für andere', 'weniger');
  assert.match(await app.button('1½ Portionen gegessen').getAttribute('class'), /\bprimary\b/);
  await press(app, 'Für mich');
  assert.equal(await title(app), 'Zutaten für 2½ Portionen');
  assert.equal(await page.locator('.fit-note').count(), 0);
  assert.equal(await fit(app).count(), 0);
  assert.deepEqual(await amounts(app), [300, 200]);
  assert.match(await app.button('Aufheben für später').getAttribute('class'), /\bprimary\b/);
  await press(app, 'Für andere');
  assert.equal(await note(app), '2½ für dich + 1 für andere');
  await press(app, 'Für andere', 'weniger');
  await press(app, 'Für mich', 'weniger');
  await app.button('1½ Portionen gegessen').click();
  await page.getByText('1½ Portionen eingetragen').waitFor();
  await app.settle();
  const [meal] = await app.db('getAll', 'meals');
  assert.equal(meal.portion, 1.5);
  assert.deepEqual(meal.items.map((entry) => entry.grams), one);
  await app.button('Rückgängig').click();
  await app.settle();
  assert.deepEqual(await app.db('getAll', 'meals'), []);
});

onBoth('fractions of one’s own are kept for later as they are', { clock: NOON }, async (app) => {
  const { page } = app;
  await open(app);
  await value(app, 'Für mich').click();
  await pick(app, 'Für mich', '¼');
  await app.button('Aufheben für später').click();
  await page.getByText('3¼ Portionen aufgehoben').waitFor();
  const [entry] = await app.db('getAll', 'prepared');
  assert.deepEqual([entry.portions, entry.left], [3.25, 3.25]);
  assert.deepEqual(entry.items.map((i) => i.grams), [120, 80]);
});

onBoth('the eighths fit on a narrow screen with large text', { clock: NOON }, async (app) => {
  const { page } = app;
  await page.setViewportSize({ width: 320, height: 640 });
  await open(app);
  await page.evaluate(() => { document.documentElement.style.fontSize = '150%'; });
  await value(app, 'Für andere').click();
  assert.deepEqual(await cutOff(page), []);
  // The name of the counter stays in one line.
  const name = await group(app, 'Für andere').locator(':scope > span').evaluate((el) => el.getClientRects().length
    && el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight));
  assert.ok(name < 1.5, String(name));
  const tops = await group(app, 'Für andere').locator('.stepper-controls > button')
    .evaluateAll((buttons) => buttons.map((button) => Math.round(button.getBoundingClientRect().top)));
  assert.ok(Math.max(...tops) - Math.min(...tops) <= 4, String(tops));
  for (const radio of await rows(app).locator('label').all()) {
    const box = await radio.boundingBox();
    assert.ok(box.height >= 44 && box.width >= 44, JSON.stringify(box));
  }
});
