// „Wie immer?“ on „Heute“: it comes and goes with the time, one tap enters one meal, and it fits a narrow screen.
import assert from 'node:assert/strict';
import { cutOff, onBoth, storedMeal, until } from './helpers.js';

// A Wednesday.
const MORNING = '2027-01-13T07:45:00+01:00';
const LONG = 'Vollkorn-Dinkelbrötchen mit Hüttenkäse, Tomaten und Schnittlauch';

/** The same meal at 08:00 on each of these days of January. */
const habit = (name, days, time = '08:00') => days.map((day) => storedMeal(`${name}-${day}`, name, [[`${name} Testzutat`, 300, 140]], {
  at: `2027-01-${String(day).padStart(2, '0')}T${time}:00+01:00`,
}));

async function store(app, meals) {
  for (const meal of meals) await app.db('putRecord', 'meals', meal);
  await app.reload();
}

const group = (page) => page.getByRole('region', { name: 'Wie immer?' });
const offer = (page, name) => page.getByRole('button', { name: new RegExp(`^${name} eintragen`) });
const cross = (page, name) => page.getByRole('button', { name: `${name} heute nicht vorschlagen` });
const today = async (app) => (await app.db('getAll', 'meals')).filter((meal) => meal.at.startsWith('2027-01-13'));
const count = async (app, n) => until(async () => (await today(app)).length === n, `${n} meals today`);

onBoth('one tap enters it once, „Rückgängig“ takes it back', { clock: MORNING }, async (app) => {
  const { page } = app;
  await store(app, habit('Testquark', [9, 10, 11, 12]));
  await offer(page, 'Testquark').waitFor();
  assert.match(await group(page).innerText(), /Testquark\s+420 kcal · 30 g Eiweiß/);
  // Below the field, which stays where it is without the group.
  const field = page.getByRole('textbox', { name: 'Was hast du gegessen?' });
  const before = await field.boundingBox();
  assert.ok((await group(page).boundingBox()).y > before.y + before.height);
  // Twice in the same instant.
  await offer(page, 'Testquark').evaluate((button) => { button.click(); button.click(); });
  await page.getByText('Eingetragen', { exact: true }).waitFor();
  await count(app, 1);
  assert.equal(await group(page).count(), 0);
  assert.deepEqual(await field.boundingBox(), before);
  const [meal] = await today(app);
  assert.equal(meal.again, true);
  assert.equal(meal.name, 'Testquark');
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await count(app, 0);
  await offer(page, 'Testquark').waitFor();
});

onBoth('„✕“ hides it for today, over a reload, and not tomorrow', { clock: MORNING }, async (app) => {
  const { page } = app;
  await store(app, [...habit('Testquark', [8, 9, 10, 11, 12]), ...habit('Testbrot', [9, 10, 11, 12])]);
  await offer(page, 'Testbrot').waitFor();
  await cross(page, 'Testquark').click();
  assert.equal(await offer(page, 'Testquark').count(), 0);
  await offer(page, 'Testbrot').waitFor();
  await page.getByRole('button', { name: 'Rückgängig' }).click();
  await offer(page, 'Testquark').waitFor();
  await page.clock.fastForward('00:02');
  await cross(page, 'Testquark').click();
  await app.reload();
  await offer(page, 'Testbrot').waitFor();
  assert.equal(await offer(page, 'Testquark').count(), 0);
  await count(app, 0);
  await page.clock.fastForward('24:00:00');
  await offer(page, 'Testquark').waitFor();
});

onBoth('it comes and goes with the time, without a reload', { clock: '2027-01-13T05:58:00+01:00' }, async (app) => {
  const { page } = app;
  await store(app, habit('Testquark', [9, 10, 11, 12]));
  assert.equal(await group(page).count(), 0);
  await page.clock.fastForward('03:00');
  await offer(page, 'Testquark').waitFor();
  await page.clock.fastForward('04:00:00');
  await until(async () => (await group(page).count()) === 0, 'gone after two hours');
});

onBoth('after one the other habit stays, and a double tap does not reach it', { clock: MORNING }, async (app) => {
  const { page } = app;
  await store(app, [...habit('Testquark', [8, 9, 10, 11, 12]), ...habit('Testkaffee', [9, 10, 11, 12])]);
  await offer(page, 'Testkaffee').waitFor();
  // The second tap comes after the rows have moved up.
  await offer(page, 'Testquark').evaluate(async (button) => {
    button.click();
    await new Promise((done) => { requestAnimationFrame(() => done()); });
    await null;
    document.querySelector('.usual-add').click();
  });
  await count(app, 1);
  await offer(page, 'Testkaffee').waitFor();
  assert.equal(await offer(page, 'Testquark').count(), 0);
  await new Promise((done) => setTimeout(done, 600));
  await count(app, 1);
  await offer(page, 'Testkaffee').click();
  await count(app, 2);
});

onBoth('only today, not on an earlier day', { clock: MORNING }, async (app) => {
  const { page } = app;
  await store(app, habit('Testquark', [8, 9, 10, 11]));
  await offer(page, 'Testquark').waitFor();
  await app.tab('Verlauf');
  await page.getByRole('button', { name: /^Mo\., 11\.1\./ }).click();
  await app.settle();
  assert.equal(await group(page).count(), 0);
});

onBoth('entered in another tab, it is not entered again here', { clock: MORNING }, async (app) => {
  const { page } = app;
  await store(app, habit('Testquark', [9, 10, 11, 12]));
  await offer(page, 'Testquark').waitFor();
  // A field in use: this tab waits with taking over what the other one stores.
  await page.getByRole('textbox', { name: 'Was hast du gegessen?' }).focus();
  const other = await app.context.newPage();
  await other.clock.install({ time: new Date(MORNING) });
  await other.goto(app.server.url);
  await offer(other, 'Testquark').click();
  await count(app, 1);
  assert.equal(await offer(page, 'Testquark').count(), 1);
  await offer(page, 'Testquark').click();
  await until(async () => (await group(page).count()) === 0, 'the offer gone');
  await count(app, 1);
});

onBoth('at 320 px and large text nothing is cut and every target is 44 px', { clock: MORNING }, async (app) => {
  const { page } = app;
  await page.setViewportSize({ width: 320, height: 640 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await store(app, [...habit(LONG, [8, 9, 10, 11, 12]), ...habit('Testbrot', [9, 10, 11, 12])]);
  for (const size of ['100%', '150%']) {
    for (const look of ['dark', 'light']) {
      await page.evaluate(([text, value]) => {
        document.documentElement.style.fontSize = text;
        window.appearance.set('look', value);
      }, [size, look]);
      await group(page).scrollIntoViewIfNeeded();
      assert.deepEqual(await cutOff(page), [], `${size} ${look}`);
      const boxes = await group(page).getByRole('button').evaluateAll((buttons) => buttons.map((button) => {
        const { width, height } = button.getBoundingClientRect();
        return [width, height];
      }));
      assert.equal(boxes.length, 4);
      for (const [width, height] of boxes) assert.ok(width >= 44 && height >= 44, `${size} ${width}×${height}`);
    }
  }
});
