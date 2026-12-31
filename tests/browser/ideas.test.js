// „Vorschläge“ with the faked Google: the typed and photographed fridge, „muss weg“, the meal by the time, ratings
// and „Mein Ziel“.
import assert from 'node:assert/strict';
import { onBoth } from './helpers.js';

const at = (time) => `2027-01-05T${time}:00+01:00`;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');

const cards = (app) => app.page.locator('.suggestion');
const names = (app) => app.page.locator('.suggestion strong').allTextContents();
const slot = (app, name) => app.page.getByRole('radio', { name, exact: true });

async function openIdeas(app, profile) {
  await app.db('putValue', 'intro', 'done');
  if (profile) await app.db('putValue', 'profile', profile);
  await app.reload();
  await app.tab('Essen');
}

async function type(app, text) {
  await app.page.getByRole('textbox', { name: 'Was ist da?' }).fill(text);
  await app.button('Dazu').click();
}

onBoth('typed things become chips that stay four days; „muss weg“ ranks first', { clock: at('12:00') }, async (app) => {
  const { page } = app;
  await openIdeas(app);
  await type(app, 'Eier, Feta und Spinat, Kartoffeln, Zwiebel, Lachs, Brokkoli');
  assert.equal(await page.locator('.tag').count(), 7);
  assert.equal(await cards(app).count(), 3);
  await app.button('Brokkoli muss weg').click();
  await app.button('Lachs muss weg').click();
  await cards(app).first().getByText('Verbraucht, was weg muss: Lachs, Brokkoli.').waitFor();
  assert.equal((await names(app))[0], 'Lachs mit Kartoffeln und Brokkoli');
  await app.button('Lachs entfernen').click();
  await app.reload();
  await app.tab('Essen');
  assert.equal(await page.locator('.tag').count(), 6);
  assert.equal(await app.button('Brokkoli muss weg').getAttribute('aria-pressed'), 'true');
  await app.button('Liste leeren').click();
  await page.locator('.tag').first().waitFor({ state: 'detached' });
  await app.button('Rückgängig').click();
  assert.equal(await page.locator('.tag').count(), 6);
  await page.clock.fastForward('24:00:00');
  await app.reload();
  await app.tab('Essen');
  assert.equal(await page.locator('.tag').count(), 6);
  for (let i = 0; i < 3; i += 1) await page.clock.fastForward('24:00:00');
  await app.reload();
  await app.tab('Essen');
  assert.equal(await page.locator('.tag').count(), 0);
  assert.equal(app.google.requests.length, 0);
});

onBoth('a photo of the fridge is read once, added to the typed things and not kept', { ai: true, clock: at('18:00') },
  async (app) => {
    const { google, page } = app;
    const gate = google.gate();
    google.answers = [{ after: gate.after, value: { found: ['Eier', 'rote Paprika', 'Feta'] } }];
    await openIdeas(app);
    await type(app, 'Eier');
    const chooser = page.waitForEvent('filechooser');
    await app.button('Foto').click();
    await (await chooser).setFiles({ name: 'k.png', mimeType: 'image/png', buffer: PNG });
    await page.getByText('Wird gelesen …').waitFor();
    assert.equal((await app.db('getAll', 'photos')).length, 1);
    gate.open();
    await app.button('Feta entfernen').waitFor();
    assert.equal(await page.locator('.tag').count(), 3);
    assert.deepEqual(await app.db('getAll', 'photos'), []);
    assert.equal((await app.db('getValue', 'counter')).flashLite, 1);
    assert.match(JSON.stringify(google.requests[0].body), /inlineData/);
  });

onBoth('the meal goes by the time and can be chosen', { clock: at('08:00') }, async (app) => {
  const { page } = app;
  await openIdeas(app);
  assert.ok(await slot(app, 'Frühstück').isChecked());
  await slot(app, 'Abend').click();
  assert.ok(await slot(app, 'Abend').isChecked());
  await page.clock.fastForward('04:00:00');
  await app.tab('Heute');
  await app.tab('Essen');
  assert.ok(await slot(app, 'Mittag').isChecked());
});

onBoth('a like lifts a dish, a dislike takes it out, and both can be taken back', { clock: at('12:00') }, async (app) => {
  const { page } = app;
  await openIdeas(app);
  const before = await names(app);
  const dislike = app.button(`${before[0]}: mag ich nicht`);
  await dislike.click();
  assert.equal(await dislike.getAttribute('aria-pressed'), 'true');
  assert.deepEqual(await names(app), before, 'nothing moves under the finger');
  await page.getByText('Wird nicht mehr vorgeschlagen.').waitFor();
  await app.reload();
  await app.tab('Essen');
  assert.ok(!(await names(app)).includes(before[0]));

  // Turning the page shows others; a liked one then leads.
  const first = await names(app);
  await app.button('Andere zeigen').click();
  const second = await names(app);
  assert.equal(new Set([...first, ...second]).size, 6, 'no dish twice');
  await app.button(`${second[2]}: mag ich`).click();
  await app.reload();
  await app.tab('Essen');
  assert.ok((await names(app)).includes(second[2]));
});

onBoth('„Mein Ziel“ changes the order and the amounts', { clock: at('12:00') }, async (app) => {
  const goal = (direction) => ({ goal: { kcal: 1100, protein: null, direction } });
  const orders = {};
  for (const direction of ['lose', 'gain']) {
    await openIdeas(app, goal(direction));
    orders[direction] = await app.page.locator('.suggestion .row-label').allTextContents();
    await app.tab('Heute');
  }
  assert.notDeepEqual(orders.lose, orders.gain);
  await app.tab('Mehr');
  await app.page.getByRole('radio', { name: 'Halten' }).click();
  await app.page.getByText('(¾ bis 1¼)').waitFor();
});

onBoth('cooking ahead shows only what reheats, and goes to the stock with the fitted amounts', { clock: at('12:00') },
  async (app) => {
    const { page } = app;
    await openIdeas(app, { goal: { kcal: 1600, protein: 100, direction: 'lose' } });
    await page.getByRole('switch', { name: 'Zum Vorkochen' }).check();
    const reheats = (await app.page.evaluate(async () => (await (await fetch('data/dishes.json')).json()).dishes))
      .filter((dish) => dish.reheats).map((dish) => dish.name);
    const shown = await names(app);
    assert.ok(shown.length === 3 && shown.every((name) => reheats.includes(name)), String(shown));
    await cards(app).first().getByText('je Portion').waitFor();
    await cards(app).first().locator('.suggestion-open').click();
    await app.settle();
    await app.heading(shown[0]).waitFor();
    const one = await page.locator('.recipe strong').allTextContents();
    await app.button('Koche ich').click();
    await app.settle();
    await app.button('Aufheben für später').click();
    await page.getByText('3 Portionen aufgehoben').waitFor();
    const [entry] = await app.db('getAll', 'prepared');
    // Cooking ahead starts with three normal portions: the page shows all of them, the stock keeps one each.
    const dishes = await page.evaluate(async () => (await (await fetch('data/dishes.json')).json()).dishes);
    const normal = dishes.find((dish) => dish.name === shown[0]).items.map((item) => item.grams);
    assert.deepEqual(entry.items.map((item) => item.grams), normal);
    assert.ok(normal.every((grams, i) => Math.abs(3 * grams - parseFloat(one[i].replace(',', '.'))) <= 2.5));
  });

onBoth('a suggestion is eaten with the amounts it shows', { clock: at('12:00') }, async (app) => {
  const { page } = app;
  await openIdeas(app, { goal: { kcal: 1400, protein: null, direction: 'lose' } });
  await cards(app).first().locator('.suggestion-open').click();
  await app.settle();
  const amounts = await page.locator('.recipe strong').allTextContents();
  await app.button('Koche ich').click();
  await app.settle();
  assert.deepEqual(await page.locator('.recipe strong').allTextContents(), amounts);
  await app.button('Gegessen').click();
  await page.getByText('1 Portion eingetragen').waitFor();
  const [meal] = await app.db('getAll', 'meals');
  assert.deepEqual(meal.items.map((item) => `${item.grams} g`), amounts);
});
