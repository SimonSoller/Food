// Small visual flaws of single views: the change of look, pressed states, targets, alignment and wrapping.
import assert from 'node:assert/strict';
import { EVENING, onBoth, storedMeal } from './helpers.js';

const box = (app, selector) => app.page.locator(selector).first().boundingBox();
const style = (app, selector, name, pseudo = null) => app.page.locator(selector).first()
  .evaluate((el, [prop, part]) => getComputedStyle(el, part)[prop], [name, pseudo]);
const middle = (rect) => rect.y + rect.height / 2;

async function start(app, { meals = [], values = {}, width = 390 } = {}) {
  await app.page.setViewportSize({ width, height: 700 });
  for (const meal of meals) await app.db('putRecord', 'meals', meal);
  for (const [key, value] of Object.entries({ intro: 'done', ...values })) await app.db('putValue', key, value);
  await app.reload();
}

const dish = {
  id: 'd1', name: 'Testtopf', minutes: 20, origin: 'own', reheats: true, createdAt: '2027-01-01T12:00:00+01:00', steps: [],
  items: [{ name: 'Testlinsen', grams: 100, kcal100: 300, protein100: 20, carbs100: 40, fat100: 2, from: 'ai' }],
};

onBoth('a change of look or of tab leaves no colour behind', { clock: EVENING }, async (app) => {
  const { page } = app;
  await start(app);
  await app.tab('Mehr');
  for (const look of ['light', 'dark', 'light']) {
    // Read in the same task as the change: nothing may still be on its way.
    const seen = await page.evaluate((value) => {
      window.appearance.set('look', value);
      const tab = document.querySelector('#tabs button:not([aria-current])');
      return {
        label: getComputedStyle(tab).color,
        icon: getComputedStyle(tab.querySelector('svg')).color,
        moving: document.getAnimations().filter((a) => /color/.test(a.transitionProperty ?? '')).length,
      };
    }, look);
    assert.equal(seen.icon, seen.label, look);
    assert.equal(seen.moving, 0, `no colour transition, ${look}`);
  }
  assert.ok(!(await style(app, '#tabs svg', 'transitionProperty')).includes('color'));
});

onBoth('what can be tapped shows the press, and is 44 px to tap', { clock: EVENING }, async (app) => {
  const { page } = app;
  await start(app, { meals: [storedMeal('a', 'Testbrei', [['Testzutat', 100, 200]], { at: EVENING })] });
  const pressed = async (selector, property = 'backgroundColor') => {
    const target = page.locator(selector).first();
    await target.scrollIntoViewIfNeeded();
    const before = await style(app, selector, property);
    const rect = await target.boundingBox();
    await page.mouse.move(rect.x + rect.width / 2, rect.y + rect.height / 2);
    await page.mouse.down();
    await page.waitForTimeout(120);
    const during = await style(app, selector, property);
    // Away before letting go: nothing is opened.
    await page.mouse.move(1, 1);
    await page.mouse.up();
    assert.notEqual(during, before, selector);
  };
  await app.meal('Testbrei').click();
  await app.settle();
  await pressed('.item-open');
  await app.tabButton('Heute').click();
  await app.tab('Mehr');
  await app.tab('Essen');
  // The radio reaches over the frame of the segments.
  const segment = await box(app, '.segmented label');
  const radio = await box(app, '.segmented input');
  assert.ok(radio.height >= 44 && radio.y < segment.y, `${radio.height}`);
});

onBoth('„So wird gerechnet“ is 44 px high', { clock: EVENING }, async (app) => {
  await start(app);
  await app.tab('Mehr');
  const found = await app.page.evaluate(() => {
    const how = document.createElement('details');
    how.className = 'how';
    how.append(document.createElement('summary'));
    document.querySelector('main').append(how);
    const height = how.firstChild.getBoundingClientRect().height;
    how.remove();
    return height;
  });
  assert.ok(found >= 44);
});

onBoth('ingredient rows are centred, and the counters stay under the finger', { clock: '2027-01-05T12:00:00+01:00' }, async (app) => {
  const { page } = app;
  await start(app, { values: { profile: { goal: { kcal: 3000, protein: 100, direction: 'keep' } } } });
  await app.tab('Essen');
  await page.locator('.suggestion .suggestion-open').first().click();
  await app.settle();
  const off = await page.locator('.recipe li').first().evaluate((li) => {
    const row = li.getBoundingClientRect();
    return [...li.children].map((el) => {
      const own = el.getBoundingClientRect();
      return Math.abs((own.top - row.top) - (row.bottom - own.bottom));
    });
  });
  assert.ok(off.every((value) => value <= 2), `${off}`);
  const plus = app.button('Für mich: eine Portion mehr');
  const before = await plus.boundingBox();
  await plus.click();
  assert.equal((await plus.boundingBox()).y, before.y);
});

onBoth('the bars move only while the same day is shown', { clock: EVENING }, async (app) => {
  const { page } = app;
  await start(app, {
    meals: [storedMeal('a', 'Testbrei', [['Testzutat', 100, 200]], { at: EVENING })],
    values: { profile: { goal: { kcal: 2000, protein: 80, direction: 'keep' } } },
  });
  assert.equal(await style(app, '.summary .bar', 'transitionProperty', '::after'), 'transform');
  assert.match(await page.locator('.summary .eaten').first().getAttribute('data-key'), /2027-01-05$/);
  await page.emulateMedia({ reducedMotion: 'reduce' });
  assert.equal(await style(app, '.summary .bar', 'transitionDuration', '::after'), '0s');
});

onBoth('„Verlauf“: the other day on one line, an empty day in line with its heading', { clock: EVENING }, async (app) => {
  const { page } = app;
  await start(app);
  await app.tab('Verlauf');
  const label = await box(app, '.other-day span');
  const field = await box(app, '.other-day input');
  assert.ok(Math.abs(middle(label) - middle(field)) <= 2, `${label.y} ${field.y}`);
  await app.settle();
  await app.button('Tag öffnen').click();
  await app.settle();
  const text = await box(app, '[data-key$=":empty"]');
  const heading = await box(app, 'main h2');
  assert.equal(text.x, heading.x);
});

onBoth('a long label of an own food leaves its field beside it, and delete is red', { clock: EVENING }, async (app) => {
  const { page } = app;
  await start(app, { values: { profile: { foods: [{ id: 'f1', name: 'Testbrot', kcal100: 240 }] } } });
  await app.tab('Mehr');
  await page.getByRole('button', { name: /^Meine Lebensmittel/ }).click();
  await app.settle();
  await page.getByRole('button', { name: /^Testbrot/ }).click();
  const tops = await page.locator('dialog .field-row').evaluateAll((rows) => rows.slice(0, 4)
    .map((row) => row.querySelector('input').getBoundingClientRect().left));
  assert.equal(new Set(tops).size, 1, `${tops}`);
  const [del, danger] = await page.evaluate(() => [
    getComputedStyle(document.querySelector('dialog .danger-quiet')).color,
    getComputedStyle(document.documentElement).getPropertyValue('--danger').trim(),
  ]);
  const rgb = `rgb(${[1, 3, 5].map((i) => parseInt(danger.slice(i, i + 2), 16)).join(', ')})`;
  assert.equal(del, rgb);
});

onBoth('at 320 px: name below the fade, the portions left on one line, one chip as wide as its word', { clock: EVENING }, async (app) => {
  const { page } = app;
  await start(app, {
    width: 320,
    values: { profile: { likes: ['würzig'] } },
  });
  await app.db('putRecord', 'dishes', dish);
  await app.db('putRecord', 'prepared', {
    id: 'v1', dishId: 'd1', name: 'Testtopf', cookedAt: '2027-01-05', items: dish.items, portions: 3, left: 2.5,
  });
  await app.reload();
  await page.locator('.stock-open').click();
  await app.settle();
  const label = await box(app, '[data-key$="amount"] .field-row span');
  const field = await box(app, '[data-key$="amount"] .field-row input');
  assert.ok(field.x > label.x + label.width - 1 && field.y < label.y + label.height, 'beside its label');
  await app.tab('Essen');
  await app.button('Meine Gerichte').click();
  await app.settle();
  await page.locator('main .meal-row').filter({ hasText: 'Testtopf' }).click();
  await app.settle();
  const back = await box(app, '.back-bar');
  const name = await box(app, 'main > .grow');
  assert.ok(name.y >= back.y + back.height + 12, 'below the fade');
  await app.tab('Mehr');
  await page.getByRole('button', { name: /^Essensprofil/ }).click();
  await app.settle();
  assert.ok((await box(app, '.btn.chip')).width < 160);
});
